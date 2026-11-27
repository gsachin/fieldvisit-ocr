{{- define "anita.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "anita.labels" -}}
app.kubernetes.io/name: anita-platform
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: anita-field-service
{{- end -}}

{{- define "anita.backend.selectorLabels" -}}
app.kubernetes.io/name: anita-backend
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "anita.dashboard.selectorLabels" -}}
app.kubernetes.io/name: anita-dashboard
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "anita.backend.image" -}}
{{- if .Values.backend.image.digest -}}
{{ printf "%s@%s" .Values.backend.image.repository .Values.backend.image.digest -}}
{{- else -}}
{{ printf "%s:%s" .Values.backend.image.repository (.Values.backend.image.tag | default .Chart.AppVersion) -}}
{{- end -}}
{{- end -}}

{{- define "anita.dashboard.image" -}}
{{- if .Values.dashboard.image.digest -}}
{{ printf "%s@%s" .Values.dashboard.image.repository .Values.dashboard.image.digest -}}
{{- else -}}
{{ printf "%s:%s" .Values.dashboard.image.repository (.Values.dashboard.image.tag | default .Chart.AppVersion) -}}
{{- end -}}
{{- end -}}

{{- define "anita.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "anita.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}
