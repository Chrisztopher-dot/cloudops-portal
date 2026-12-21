output "high_cpu_alarm_name" {
  value = aws_cloudwatch_metric_alarm.high_cpu.alarm_name
}

output "budget_name" {
  value = aws_budgets_budget.monthly_cost.name
}
