# CRUD App infrastructure

The CDK stack provisions one VPC with public application subnets and isolated database subnets, a single-instance Elastic Beanstalk API, an RDS PostgreSQL database, and an API Gateway HTTPS endpoint. The root site remains on GitHub Pages at `imew.online`. The API uses `api.imew.online` when a regional certificate ARN is supplied. CloudFront is deferred until AWS verifies this account for CloudFront resource creation.

The database uses a generated password from Secrets Manager. The administrator password is a separate generated secret named `crud-app/admin-password`. Elastic Beanstalk fetches both secrets into environment variables. Its predeploy hook initializes the schema, imports the ten example employees when the table is empty, and creates the administrator `wangyihuihn@163.com`.

Set `AWS_PROFILE=agent-toolkit` and `AWS_REGION=ap-southeast-2`. Install with `npm install`, inspect the template with `npm run synth`, and review changes with `npm run diff`. Deploy with `npm run deploy -- -c certificateArn=<ap-southeast-2 ACM certificate ARN>`. The certificate must cover `api.imew.online`. When present, the stack creates the Route 53 `api` alias record.

The Beanstalk environment uses a single public instance. RDS is not publicly accessible. The AWS Free plan used for this deployment permits a one-day automated backup retention period. Retain the database and its secret when changing or removing the application stack.
