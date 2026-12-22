output "region" {
  value = var.region
}

output "project" {
  value = var.project
}

output "cluster_name" {
  value = module.eks.cluster_name
}

output "cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "cluster_ca" {
  value = module.eks.cluster_certificate_authority_data
}

output "vpc_id" {
  value = module.vpc.vpc_id
}

output "secret_arns" {
  value = [aws_secretsmanager_secret.app.arn, aws_secretsmanager_secret.grafana.arn]
}
