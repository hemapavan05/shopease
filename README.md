# ShopEase: e-commerce microservices on Amazon EKS

## Architecture
```
Browser -> ALB (Ingress) -+-> /              frontend         React + nginx
                          +-> /api/products  product-service  Node/Express -+
                          +-> /api/users     user-service     Node/Express -+-> RDS PostgreSQL
                          +-> /api/orders    order-service    Node/Express -+   (one schema each)
                                                  '-> product-service /internal/* (reserve stock)

GitHub Actions -> test, scan, push to ECR -> commit image tag -> Argo CD syncs to EKS
Prometheus scrapes /metrics -> Grafana dashboard + alert rules
Secrets Manager -> External Secrets Operator -> Kubernetes Secrets
```

## Layout
| Path | What it holds |
|---|---|
| `app/` | Frontend and the three services, each with a Dockerfile |
| `docker-compose.yml` | Run everything locally |
| `infra/terraform/00-bootstrap` | State bucket and GitHub OIDC roles (run once) |
| `infra/terraform/01-infra` | VPC, EKS, RDS, ECR, Secrets Manager |
| `infra/terraform/02-platform` | Load balancer controller, External Secrets, Argo CD |
| `gitops/` | Argo CD applications, monitoring, dashboard, alerts |
| `k8s/` | Application manifests (Kustomize) |
| `.github/workflows/` | `app.yml` and `terraform.yml` |

## Run locally
```bash
docker compose up --build          # http://localhost:8080
./scripts/smoke-test.sh            # in a second terminal
```

## Deploy to AWS
You need an AWS account with admin access, a GitHub repository, and the `aws`,
`terraform` (1.11+), `kubectl` and `gh` CLIs.

**This costs money** while it runs (EKS control plane, three t3.large nodes, NAT
gateway, load balancer, RDS), likely several hundred US dollars a month. Check the
AWS Pricing Calculator, and tear it down when you are done.

### 1. Push the code
```bash
git init -b main && git add . && git commit -m "initial commit"
gh repo create shopease --private --source . --push
```
Workflows triggered by this first push will fail because AWS is not set up yet. That is expected.

### 2. Bootstrap AWS (once, from your machine)
```bash
gh api repos/OWNER/shopease/actions/oidc/customization/sub --jq .sub_claim_prefix
cd infra/terraform/00-bootstrap
terraform init
terraform apply -var='github_sub_prefix=<output of the command above>'
```
If that command prints nothing, use `repo:OWNER/shopease`. Keep the local
`terraform.tfstate` from this folder somewhere safe.

### 3. Configure GitHub
Settings > Secrets and variables > Actions > **Variables**:

| Variable | Value |
|---|---|
| `AWS_REGION` | `ap-south-1` |
| `TF_STATE_BUCKET` | bootstrap output |
| `AWS_TF_ROLE_ARN` | bootstrap output |
| `AWS_BUILD_ROLE_ARN` | bootstrap output |
| `EXTRA_ADMIN_ARNS` | your IAM user/role, e.g. `["arn:aws:iam::111122223333:user/you"]` (needed for kubectl) |

- Private repository: add a **secret** `GITOPS_REPO_TOKEN`, a fine-grained token with read-only "Contents" access to this repo.
- Settings > Environments > create `production` and add a required reviewer (availability on private repos depends on your GitHub plan).
- The app pipeline commits to `main`. If you protect that branch, allow this commit or move the image tags to a separate repo.

### 4. Build the infrastructure
Actions > **terraform** > Run workflow. Review the plan, then approve `apply`. Allow 20-30 minutes.

### 5. Deploy the application
Actions > **app** > Run workflow. It builds the images and commits their tags; Argo CD
deploys within a few minutes. Until this has run, the `shopease` app shows image pull errors.

### 6. Open everything
```bash
aws eks update-kubeconfig --name shopease --region ap-south-1
kubectl -n argocd get applications
kubectl -n shopease get ingress                      # ADDRESS is the shop URL

# Argo CD: https://localhost:8081  (user: admin)
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d; echo
kubectl -n argocd port-forward svc/argocd-server 8081:443

# Grafana: http://localhost:3000  (user: admin) > dashboard "ShopEase Overview"
aws secretsmanager get-secret-value --secret-id shopease/prod/grafana --query SecretString --output text
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80

# Prometheus: http://localhost:9090
kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090
```

## Before real customers use it
This is a working starting point, not a hardened production system.
- **Turn on HTTPS.** Passwords travel in clear text until you do. Request an ACM
  certificate for your domain and add to `k8s/base/ingress.yaml`:
  ```yaml
  alb.ingress.kubernetes.io/certificate-arn: <certificate ARN>
  alb.ingress.kubernetes.io/listen-ports: '[{"HTTP":80},{"HTTPS":443}]'
  alb.ingress.kubernetes.io/ssl-redirect: "443"
  ```
- Give each service its own database user (all three share the master user now).
- Add rate limiting or AWS WAF, especially on login.
- Send alerts somewhere: configure an Alertmanager receiver in `gitops/apps/templates/monitoring.yaml`.
- There is no payment step. Order + stock reservation uses a simple compensating call; use an outbox or queue for stronger guarantees.
- Narrow the Terraform CI role (it has AdministratorAccess) and use one NAT gateway per zone and Multi-AZ RDS.

## Troubleshooting
| Symptom | Check |
|---|---|
| "Not authorized to perform sts:AssumeRoleWithWebIdentity" | `github_sub_prefix` does not match your repo |
| Pods `ImagePullBackOff` | Run the `app` workflow |
| Pods `CreateContainerConfigError` | `kubectl -n shopease describe externalsecret app-secrets` |
| Ingress has no address | `kubectl -n kube-system logs deploy/aws-load-balancer-controller` |

## Tear down
See `scripts/destroy.sh`. Do not run `terraform destroy` first: the load balancer
created by Kubernetes would be left behind and block VPC deletion. Afterwards, the
state bucket, bootstrap roles, secrets (7-day recovery window) and final DB snapshot remain.
