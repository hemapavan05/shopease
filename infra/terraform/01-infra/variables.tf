variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "project" {
  type    = string
  default = "shopease"
}

variable "kubernetes_version" {
  type    = string
  default = "1.36"
}

variable "admin_principal_arns" {
  type        = list(string)
  description = "IAM role/user ARNs that get cluster-admin. Must include the Terraform CI role."
}

variable "node_instance_type" {
  type    = string
  default = "t3.large"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_deletion_protection" {
  type    = bool
  default = true
}
