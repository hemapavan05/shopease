module "lbc_pod_identity" {
  source  = "terraform-aws-modules/eks-pod-identity/aws"
  version = "~> 2.0"

  name                            = "${local.infra.project}-lbc"
  attach_aws_lb_controller_policy = true
  associations = {
    main = {
      cluster_name    = local.infra.cluster_name
      namespace       = "kube-system"
      service_account = "aws-load-balancer-controller"
    }
  }
}

module "eso_pod_identity" {
  source  = "terraform-aws-modules/eks-pod-identity/aws"
  version = "~> 2.0"

  name                                  = "${local.infra.project}-external-secrets"
  attach_external_secrets_policy        = true
  external_secrets_secrets_manager_arns = local.infra.secret_arns
  associations = {
    main = {
      cluster_name    = local.infra.cluster_name
      namespace       = "external-secrets"
      service_account = "external-secrets"
    }
  }
}

resource "helm_release" "lbc" {
  name       = "aws-load-balancer-controller"
  namespace  = "kube-system"
  repository = "https://aws.github.io/eks-charts"
  chart      = "aws-load-balancer-controller"
  version    = "3.3.0"

  values = [yamlencode({
    clusterName    = local.infra.cluster_name
    region         = var.region
    vpcId          = local.infra.vpc_id
    serviceAccount = { name = "aws-load-balancer-controller" }
  })]

  depends_on = [module.lbc_pod_identity]
}

resource "helm_release" "external_secrets" {
  name             = "external-secrets"
  namespace        = "external-secrets"
  create_namespace = true
  repository       = "https://charts.external-secrets.io"
  chart            = "external-secrets"
  version          = "2.11.0"

  values = [yamlencode({
    serviceAccount = { name = "external-secrets" }
  })]

  depends_on = [module.eso_pod_identity, helm_release.lbc]
}

resource "helm_release" "argocd" {
  name             = "argocd"
  namespace        = "argocd"
  create_namespace = true
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-cd"
  version          = "10.1.3"

  depends_on = [helm_release.lbc]
}

# The single "app of apps" Application. Argo CD manages everything else from git.
resource "helm_release" "root_app" {
  name      = "root-app"
  namespace = "argocd"
  chart     = "${path.module}/charts/root-app"

  values = [yamlencode({
    repoURL  = var.gitops_repo_url
    revision = var.gitops_revision
    region   = var.region
  })]

  set_sensitive = [{
    name  = "repoToken"
    value = var.gitops_repo_token
  }]

  depends_on = [helm_release.argocd, helm_release.external_secrets]
}
