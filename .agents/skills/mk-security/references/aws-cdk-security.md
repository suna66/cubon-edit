# AWS CDK & CloudFormation Local Security Review (`mk-security`)

## Detect & Scope
- Inspect CDK source (`*.ts`, `*.py`, `*.java`, `*.go`, `*.cs`), `cdk.json`, stacks, constructs, and any already-synthesized CloudFormation templates (`cdk.out/*.template.json`, `*.yaml`/`*.yml`).
- Never access live AWS APIs (`aws ...`, `cdk deploy`, `cdk diff` against live accounts, or context lookups).

## Safe Static Command Boundaries
- `cdk synth` executes application code and may contact AWS or external services; inspect side effects and request explicit user approval before running it. Never run `cdk deploy` or `cdk destroy`.
- Use already-installed `cdk-nag` (`AwsSolutionsChecks`), CloudFormation Guard, Checkov, or Trivy config only if safe and non-mutating. Never auto-install tools or add silent `NagSuppressions` / rule suppressions.

## Security Checklist
- **Network & Unnecessary Open Ports (Priority):**
  - Security Groups using `Peer.anyIpv4()` / `Peer.anyIpv6()` (`0.0.0.0/0`, `::/0`) with `Port.allTraffic()`, SSH (`22`), RDP (`3389`), databases (`3306`, `5432`, `1433`, `1521`, `6379`, `27017`, `9200`), internal admin/metrics ports, or wide `Port.tcpRange(...)`.
  - Overly broad `allowAllOutbound: true` in restricted workloads; RDS/Aurora/Redshift/OpenSearch/ElastiCache placed in `SubnetType.PUBLIC` or with `publiclyAccessible: true`.
  - Unauthenticated Lambda Function URLs (`FunctionUrlAuthType.NONE`) or public API Gateway endpoints lacking authorizers, throttling, or WAF where exposed.
- **IAM & Trust Policies:**
  - Wildcard `actions: ['*']` (or `iam:*`, `s3:*`) or `resources: ['*']` in `PolicyStatement` / inline policies; overly broad `Principal: '*'` trust policies; cross-account trust without `ExternalId`; overly privileged Lambda/ECS/EC2 execution roles.
- **Storage, Encryption & Data Protection:**
  - S3 buckets missing `blockPublicAccess: BlockPublicAccess.BLOCK_ALL`, `enforceSSL: true`, `encryption` (`S3_MANAGED` or `KMS`), or versioning/access logging where needed.
  - CloudFront origin protection (missing OAC/OAI leaving S3 or ALB origin directly reachable).
  - Unencrypted RDS/EBS/EFS/DynamoDB/SQS/SNS/KMS, KMS keys missing `enableKeyRotation: true`, stateful production stores missing `deletionProtection` or automated backup retention.
- **Secrets, Compute & Observability:**
  - Plaintext secrets in `environment: { ... }`, CloudFormation `Parameters` (without `NoEcho` + dynamic Secrets Manager/SSM references), or UserData instead of Secrets Manager / SSM `SecureString`.
  - EC2 / Launch Templates missing IMDSv2 (`requireImdsv2: true`), Cognito weak password/MFA/callback policies, missing CloudTrail, VPC Flow Logs, WAF, ALB/API Gateway access logs, or log retention.
- **Cross-Layer Verification:** Trace `client -> edge/CloudFront/API Gateway -> Lambda/ECS/EC2 -> data store` and verify object/tenant-level authorization separately in application code. Static CDK cannot prove live cloud posture or drift.
