output "instance_id" {
  value = aws_instance.cloudops.id
}

output "instance_arn" {
  value = aws_instance.cloudops.arn
}

output "public_ip" {
  value = aws_instance.cloudops.public_ip
}
