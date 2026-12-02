#!/usr/bin/env bash
set -euo pipefail

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-trivia-live}"

echo "Deleting resource group $RESOURCE_GROUP and all trivia app resources..."
az group delete --name "$RESOURCE_GROUP" --yes --no-wait
echo "Teardown initiated."
