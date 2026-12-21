#!/bin/sh
# Copies only the public site files into _site/, which is what gets published.
# Used by the S3 deploy (.github/workflows/deploy.yml) and the Azure deploy (deploy-azure.yml).
# A new top-level site file must be added here, or it won't go live.
set -eu
rm -rf _site
mkdir _site
cp index.html styles.css main.js theme.js resume.pdf staticwebapp.config.json _site/
cp -R images game _site/
