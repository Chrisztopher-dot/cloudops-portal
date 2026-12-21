{{- define "cloudops-portal.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "cloudops-portal.fullname" -}}
{{- printf "%s-%s" .Release.Name (include "cloudops-portal.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "cloudops-portal.labels" -}}
app.kubernetes.io/name: {{ include "cloudops-portal.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}
