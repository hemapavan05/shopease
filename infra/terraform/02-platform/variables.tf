variable "region" {
  type    = string
  default = "ap-south-1"
}

variable "state_bucket" {
  type = string
}

variable "gitops_repo_url" {
  type        = string
  description = "HTTPS URL of this git repository"
}

variable "gitops_revision" {
  type    = string
  default = "main"
}

variable "gitops_repo_token" {
  type        = string
  default     = ""
  sensitive   = true
  description = "Read-only token, only needed if the repository is private"
}
