import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as eb from 'aws-cdk-lib/aws-elasticbeanstalk';
import * as assets from 'aws-cdk-lib/aws-s3-assets';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as route53Targets from 'aws-cdk-lib/aws-route53-targets';
import { Construct } from 'constructs';
import path from 'node:path';

interface CrudAppStackProps extends cdk.StackProps {
  certificateArn?: string;
}

export class CrudAppStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: CrudAppStackProps) {
    super(scope, id, props);

    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: 'database', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    const apiSecurityGroup = new ec2.SecurityGroup(this, 'ApiSecurityGroup', { vpc });
    apiSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80));
    const dbSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', { vpc });
    dbSecurityGroup.addIngressRule(apiSecurityGroup, ec2.Port.tcp(5432));

    const database = new rds.DatabaseInstance(this, 'Database', {
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [dbSecurityGroup],
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_16 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      credentials: rds.Credentials.fromGeneratedSecret('crudadmin'),
      databaseName: 'crud_app',
      allocatedStorage: 20,
      multiAz: false,
      publiclyAccessible: false,
      storageEncrypted: true,
      backupRetention: cdk.Duration.days(1),
      deletionProtection: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const adminPassword = new secretsmanager.Secret(this, 'AdminPassword', {
      secretName: 'crud-app/admin-password',
      generateSecretString: { passwordLength: 24, excludePunctuation: true },
    });

    const instanceRole = new iam.Role(this, 'ApiInstanceRole', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      managedPolicies: [iam.ManagedPolicy.fromAwsManagedPolicyName('AWSElasticBeanstalkWebTier')],
    });
    database.secret?.grantRead(instanceRole);
    adminPassword.grantRead(instanceRole);
    const instanceProfile = new iam.CfnInstanceProfile(this, 'ApiInstanceProfile', { roles: [instanceRole.roleName] });
    const serviceRole = new iam.Role(this, 'BeanstalkServiceRole', {
      assumedBy: new iam.ServicePrincipal('elasticbeanstalk.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSElasticBeanstalkEnhancedHealth'),
        iam.ManagedPolicy.fromAwsManagedPolicyName('AWSElasticBeanstalkManagedUpdatesCustomerRolePolicy'),
      ],
    });

    const source = new assets.Asset(this, 'ServerBundle', {
      path: path.resolve(__dirname, '../../server'),
      exclude: ['node_modules', '.env', '.env.*', 'test', '*.log'],
    });
    const application = new eb.CfnApplication(this, 'BeanstalkApplication', { applicationName: 'crud-app-api' });
    const version = new eb.CfnApplicationVersion(this, 'ApiVersion', {
      applicationName: application.ref,
      sourceBundle: { s3Bucket: source.s3BucketName, s3Key: source.s3ObjectKey },
    });
    const setting = (namespace: string, optionName: string, value: string): eb.CfnEnvironment.OptionSettingProperty => ({ namespace, optionName, value });
    const options = [
      setting('aws:elasticbeanstalk:environment', 'EnvironmentType', 'SingleInstance'),
      setting('aws:elasticbeanstalk:environment', 'ServiceRole', serviceRole.roleName),
      setting('aws:autoscaling:launchconfiguration', 'IamInstanceProfile', instanceProfile.ref),
      setting('aws:autoscaling:launchconfiguration', 'InstanceType', 't3.micro'),
      setting('aws:autoscaling:launchconfiguration', 'SecurityGroups', apiSecurityGroup.securityGroupId),
      setting('aws:ec2:vpc', 'VPCId', vpc.vpcId),
      setting('aws:ec2:vpc', 'Subnets', vpc.publicSubnets.map(subnet => subnet.subnetId).join(',')),
      setting('aws:ec2:vpc', 'AssociatePublicIpAddress', 'true'),
      setting('aws:elasticbeanstalk:application:environment', 'NODE_ENV', 'production'),
      setting('aws:elasticbeanstalk:application:environment', 'APP_ORIGIN', 'https://imew.online'),
      setting('aws:elasticbeanstalk:application:environment', 'PGHOST', database.dbInstanceEndpointAddress),
      setting('aws:elasticbeanstalk:application:environment', 'PGPORT', database.dbInstanceEndpointPort),
      setting('aws:elasticbeanstalk:application:environment', 'PGUSER', 'crudadmin'),
      setting('aws:elasticbeanstalk:application:environment', 'PGDATABASE', 'crud_app'),
      setting('aws:elasticbeanstalk:application:environment', 'ADMIN_EMAIL', 'wangyihuihn@163.com'),
      setting('aws:elasticbeanstalk:application:environmentsecrets', 'PGPASSWORD', `${database.secret!.secretArn}:password`),
      setting('aws:elasticbeanstalk:application:environmentsecrets', 'ADMIN_PASSWORD', adminPassword.secretArn),
    ];
    const environment = new eb.CfnEnvironment(this, 'ApiEnvironment', {
      applicationName: application.ref,
      environmentName: 'crud-app-api-dev',
      solutionStackName: '64bit Amazon Linux 2023 v6.12.8 running Node.js 22',
      versionLabel: version.ref,
      optionSettings: options,
    });
    environment.addResourceDependency(instanceProfile);

    const api = new apigwv2.CfnApi(this, 'PublicApi', { name: 'crud-app-api', protocolType: 'HTTP' });
    const integration = new apigwv2.CfnIntegration(this, 'BeanstalkIntegration', {
      apiId: api.ref,
      integrationType: 'HTTP_PROXY',
      integrationMethod: 'ANY',
      integrationUri: `http://${environment.attrEndpointUrl}`,
      payloadFormatVersion: '1.0',
    });
    new apigwv2.CfnRoute(this, 'DefaultRoute', {
      apiId: api.ref,
      routeKey: '$default',
      target: `integrations/${integration.ref}`,
    });
    const stage = new apigwv2.CfnStage(this, 'DefaultStage', { apiId: api.ref, stageName: '$default', autoDeploy: true });
    if (props.certificateArn) {
      const domain = new apigwv2.CfnDomainName(this, 'ApiDomain', {
        domainName: 'api.imew.online',
        domainNameConfigurations: [{ certificateArn: props.certificateArn, endpointType: 'REGIONAL', securityPolicy: 'TLS_1_2' }],
      });
      new apigwv2.CfnApiMapping(this, 'ApiMapping', { apiId: api.ref, domainName: domain.ref, stage: stage.ref });
      const zone = route53.HostedZone.fromLookup(this, 'DomainZone', { domainName: 'imew.online' });
      new route53.ARecord(this, 'ApiRecord', {
        zone,
        recordName: 'api',
        target: route53.RecordTarget.fromAlias(new route53Targets.ApiGatewayv2DomainProperties(domain.attrRegionalDomainName, domain.attrRegionalHostedZoneId)),
      });
    }

    new cdk.CfnOutput(this, 'DatabaseEndpoint', { value: database.dbInstanceEndpointAddress });
    new cdk.CfnOutput(this, 'BeanstalkEndpoint', { value: environment.attrEndpointUrl });
    new cdk.CfnOutput(this, 'ApiGatewayEndpoint', { value: api.attrApiEndpoint });
    new cdk.CfnOutput(this, 'AdminPasswordSecretArn', { value: adminPassword.secretArn });
  }
}
