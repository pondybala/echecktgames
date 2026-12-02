#!/usr/bin/env bash
set -euo pipefail

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-trivia-live}"
LOCATION="${LOCATION:-westus2}"
APP_NAME="${APP_NAME:-trivia-live-app}"
ENV_NAME="${ENV_NAME:-trivia-live-env}"

echo "Ensuring resource group $RESOURCE_GROUP exists..."
az group create --name "$RESOURCE_GROUP" --location "$LOCATION" --output none

ACR_NAME=$(az acr list --resource-group "$RESOURCE_GROUP" --query "[0].name" -o tsv || true)
if [ -z "$ACR_NAME" ]; then
  ACR_NAME="acrtrivialive$RANDOM"
  echo "Creating Azure Container Registry $ACR_NAME..."
  az acr create \
    --name "$ACR_NAME" \
    --resource-group "$RESOURCE_GROUP" \
    --location "$LOCATION" \
    --sku Basic \
    --admin-enabled true \
    --output none
else
  echo "Using existing ACR $ACR_NAME (enabling admin pull credentials)..."
  az acr update --name "$ACR_NAME" --admin-enabled true --output none
fi

ACR_USER=$(az acr credential show --name "$ACR_NAME" --query username -o tsv)
ACR_PASS=$(az acr credential show --name "$ACR_NAME" --query "passwords[0].value" -o tsv)

echo "Deploying $APP_NAME to Azure Container Apps ($RESOURCE_GROUP / $LOCATION)..."

az containerapp up \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --environment "$ENV_NAME" \
  --source . \
  --registry-server "${ACR_NAME}.azurecr.io" \
  --registry-username "$ACR_USER" \
  --registry-password "$ACR_PASS" \
  --target-port 8080 \
  --ingress external \
  --env-vars \
    PORT=8080 \
    ENABLE_REDIS_ADAPTER=false \
    DEFAULT_TIME_LIMIT_SEC=30 \
    MAX_POINTS_PER_PLAYER=600 \
    PARTICIPATION_BONUS=200

az containerapp update \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --min-replicas 1 \
  --max-replicas 1

FQDN=$(az containerapp show \
  --name "$APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query properties.configuration.ingress.fqdn \
  --output tsv)

echo "Deployed! Live URL: https://${FQDN}"
echo "Health check: https://${FQDN}/health"
