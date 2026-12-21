output "edge_security_group_id" {
  value = aws_security_group.edge.id
}

output "internal_security_group_id" {
  value = aws_security_group.internal.id
}
