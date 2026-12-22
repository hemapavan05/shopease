# Run ONCE from your laptop with admin credentials. Creates what GitHub Actions
# needs before it can run: the Terraform state bucket, OIDC trust and two IAM roles.
terraform {
  required_version = ">= 1.11"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.region
}

variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "project" {
  type    = string
  default = "shopease"
}

variable "github_sub_prefix" {
  type        = string
  description = "OIDC subject prefix of your repo. Get it with: gh api repos/OWNER/REPO/actions/oidc/customization/sub --jq .sub_claim_prefix (looks like repo:owner/repo or repo:owner@123/repo@456)"
  validation {
    condition     = startswith(var.github_sub_prefix, "repo:")
    error_message = "Must start with \"repo:\"."
  }
}

variable "create_oidc_provider" {
  type        = bool
  default     = true
  description = "Set false if this AWS account already has the GitHub OIDC provider."
}

data "aws_caller_identity" "current" {}

resource "aws_s3_bucket" "state" {
  bucket = "${var.project}-tfstate-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "state" {
  bucket = aws_s3_bucket.state.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "aws:kms"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "state" {
  bucket                  = aws_s3_bucket.state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_oidc_provider ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

locals {
  oidc_arn = var.create_oidc_provider ? aws_iam_openid_connect_provider.github[0].arn : "arn:aws:iam::${data.aws_caller_identity.current.account_id}:oidc-provider/token.actions.githubusercontent.com"
  roles = {
    terraform = ["${var.github_sub_prefix}:ref:refs/heads/main", "${var.github_sub_prefix}:environment:production"]
    build     = ["${var.github_sub_prefix}:ref:refs/heads/main"]
  }
}

data "aws_iam_policy_document" "trust" {
  for_each = local.roles
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.oidc_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = each.value
    }
  }
}

resource "aws_iam_role" "github" {
  for_each           = local.roles
  name               = "${var.project}-gha-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.trust[each.key].json
}

# Terraform creates IAM, VPC, EKS and RDS, so it gets admin. Narrow this for production.
resource "aws_iam_role_policy_attachment" "terraform_admin" {
  role       = aws_iam_role.github["terraform"].name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}

# The build role can only push images to this project's repositories.
data "aws_iam_policy_document" "ecr_push" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    actions = [
      "ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:CompleteLayerUpload",
      "ecr:DescribeImages", "ecr:InitiateLayerUpload", "ecr:PutImage", "ecr:UploadLayerPart",
    ]
    resources = ["arn:aws:ecr:${var.region}:${data.aws_caller_identity.current.account_id}:repository/${var.project}/*"]
  }
}

resource "aws_iam_role_policy" "ecr_push" {
  role   = aws_iam_role.github["build"].id
  policy = data.aws_iam_policy_document.ecr_push.json
}

output "TF_STATE_BUCKET" {
  value = aws_s3_bucket.state.bucket
}

output "AWS_TF_ROLE_ARN" {
  value = aws_iam_role.github["terraform"].arn
}

output "AWS_BUILD_ROLE_ARN" {
  value = aws_iam_role.github["build"].arn
}
