#!/bin/bash

# Exit on error
set -e

echo "===== Starting production deployment ====="

# Step 1: Pull latest code
#echo "Pulling latest code..."
#git pull

# Step 2: Install dependencies
echo "Installing dependencies..."
npm i

# Step 3: Sitemap is generated dynamically (app/sitemap.ts → /centers/sitemap.xml)
# from Strapi, cached 24h. A leftover static public/sitemap.xml would hide that route.
if [ -f public/sitemap.xml ]; then
  echo "Removing static public/sitemap.xml so the dynamic sitemap can be served..."
  rm -f public/sitemap.xml
fi

# Step 4: Build the application
# Next.js loads .env (base config) + .env.production (overrides STRAPI_BASE_URL, NEXT_APP_URL)
echo "Building the application..."
npm run build

# Step 5: Restart PM2 (zero-downtime swap)
if pm2 list | grep -q "bkcenters"; then
    echo "Restarting existing PM2 process..."
    pm2 restart bkcenters
else
    echo "Starting application with PM2 on port 5400..."
    PORT=5400 pm2 start npm --name bkcenters -- start
fi

# Step 6: Save PM2 configuration
echo "Saving PM2 configuration..."
pm2 save

echo "===== Deployment completed successfully ====="
echo "Application is running on port 5400"
echo ""
echo "To update data without rebuilding, run: npm run strapi-sync"
echo "Sitemap is dynamic: https://www.brahmakumaris.com/centers/sitemap.xml"

# Offer to clear Cloudflare's copy of /centers (asks y/N, 30 s; does nothing on a
# machine without the purge token — see scripts/bk-cf-purge.sh in the bkone repo).
if command -v bk-cf-purge >/dev/null; then bk-cf-purge /centers:5400; fi
