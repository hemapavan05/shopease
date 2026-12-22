data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, 2)
}

module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 6.0"

  name             = var.project
  cidr             = "10.20.0.0/16"
  azs              = local.azs
  private_subnets  = ["10.20.0.0/19", "10.20.32.0/19"]
  public_subnets   = ["10.20.96.0/22", "10.20.100.0/22"]
  database_subnets = ["10.20.110.0/24", "10.20.111.0/24"]

  enable_nat_gateway = true
  single_nat_gateway = true # cheaper; use one per AZ for production

  public_subnet_tags  = { "kubernetes.io/role/elb" = 1 }
  private_subnet_tags = { "kubernetes.io/role/internal-elb" = 1 }
}
