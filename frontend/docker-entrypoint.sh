#!/bin/sh
set -e

# If API_URL is set, replace the static config with one that proxies /api/ to the backend.
# If API_URL is not set, the static config (already in the image) handles SPA routing.
if [ -n "$API_URL" ]; then
  cat > /etc/nginx/conf.d/default.conf << EOF
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass $API_URL;
        proxy_http_version 1.1;
        proxy_set_header Host \$http_host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    error_page 404 /index.html;
}
EOF
fi

exec nginx -g 'daemon off;'
