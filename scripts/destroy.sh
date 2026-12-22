#!/usr/bin/env bash
# Removes everything except the bootstrap stack. Run from the repo root with admin
# credentials for a principal listed in EXTRA_ADMIN_ARNS.
# Usage: TF_STATE_BUCKET=... AWS_REGION=... REPO_URL=... ADMIN_ARNS='["arn:..."]' ./scripts/destroy.sh
set -euo pipefail
: "${TF_STATE_BUCKET:?}" "${AWS_REGION:?}" "${REPO_URL:?}" "${ADMIN_ARNS:?}"
export TF_VAR_region=$AWS_REGION TF_VAR_state_bucket=$TF_STATE_BUCKET TF_VAR_gitops_repo_url=$REPO_URL
export TF_VAR_admin_principal_arns=$ADMIN_ARNS TF_VAR_db_deletion_protection=false

read -r -p "This DELETES the cluster and database. Type 'destroy' to continue: " answer
[ "$answer" = destroy ] || exit 1

init() { terraform -chdir="infra/terraform/$1" init -input=false -reconfigure -backend-config="bucket=$TF_STATE_BUCKET" \
  -backend-config="key=$2" -backend-config="region=$AWS_REGION" -backend-config="use_lockfile=true"; }

aws eks update-kubeconfig --name shopease --region "$AWS_REGION"
# Delete the apps first so the controller can remove the load balancer and volumes.
kubectl -n argocd delete application root --wait=true --timeout=15m
kubectl -n monitoring delete pvc --all --wait=true

init 02-platform platform.tfstate
terraform -chdir=infra/terraform/02-platform destroy
init 01-infra infra.tfstate
# Turn off RDS deletion protection, then destroy. A final DB snapshot is kept.
terraform -chdir=infra/terraform/01-infra apply -target=aws_db_instance.main
terraform -chdir=infra/terraform/01-infra destroy
