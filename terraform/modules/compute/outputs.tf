output "instance_id" {
  value = aws_instance.cloudops.id
}

output "public_ip" {
  value = aws_instance.cloudops.public_ip
}
