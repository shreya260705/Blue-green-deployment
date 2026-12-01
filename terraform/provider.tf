provider "aws" {
  region  = var.aws_region
  profile = "cloudvault-console"

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}