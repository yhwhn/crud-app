import * as cdk from 'aws-cdk-lib';
import { CrudAppStack } from '../lib/crud-app-stack';

const app = new cdk.App();
const account = process.env.CDK_DEFAULT_ACCOUNT;
const region = process.env.CDK_DEFAULT_REGION;
if (!account || !region) throw new Error('Set AWS_PROFILE and AWS_REGION before synthesizing');
new CrudAppStack(app, 'CrudAppStep3', {
  env: { account, region },
  certificateArn: app.node.tryGetContext('certificateArn'),
});
