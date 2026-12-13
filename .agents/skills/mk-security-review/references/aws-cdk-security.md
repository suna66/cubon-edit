# AWS CDK and CloudFormation local security review
- Inspect CDK source, `cdk.json`, stacks, constructs and existing synthesized CloudFormation templates; never access live AWS APIs.
- `cdk synth` executes application code and may contact services; inspect side effects and request authorization when necessary. Never deploy.
- Use existing cdk-nag/AwsSolutionsChecks, CloudFormation Guard or Checkov if available and safe. Do not install or add rule suppressions automatically.
- Review IAM trust/wildcards, S3 public access/encryption, VPC/SG ingress, RDS public access, Lambda/ECS roles, API Gateway auth, CloudFront origin protection, Cognito, Secrets Manager/KMS, logging and WAF where relevant.
- Trace client -> edge/API -> workload -> data store and check app-level authorization separately. Static CDK cannot prove live cloud posture.
