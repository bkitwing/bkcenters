#!/bin/bash

# The new build goes into a spare folder (.next-a or .next-b) while the live
# app keeps serving the current one; only when the build has succeeded does
# .next-current point at the new folder and the app restart. A failed build
# changes nothing on the live site, and the previous build stays on disk:
#   rollback:  echo <previous folder> > .next-current && pm2 restart bkcenters
# (next.config.js reads .next-current; Next.js 16 builds must be served from
# the folder they were built in, so folders are never renamed.)

# Exit on error
set -e
cd "$(dirname "${BASH_SOURCE[0]}")"

echo "===== Starting production deployment ====="

# Step 1: Pull latest code
#echo "Pulling latest code..."
#git pull

# Step 2: Install dependencies
echo "Installing dependencies..."
# (npm install, not npm ci: ci deletes node_modules while the app is running.)
npm i

# Step 3: Sitemap is generated dynamically (app/sitemap.ts → /centers/sitemap.xml)
# from Strapi, cached 24h. A leftover static public/sitemap.xml would hide that route.
if [ -f public/sitemap.xml ]; then
  echo "Removing static public/sitemap.xml so the dynamic sitemap can be served..."
  rm -f public/sitemap.xml
fi

# Step 4: Build the application
# Next.js loads .env (base config) + .env.production (overrides STRAPI_BASE_URL, NEXT_APP_URL)
current=$(cat .next-current 2>/dev/null || echo .next)
if [ "$current" = ".next-a" ]; then target=.next-b; else target=.next-a; fi
echo "Building the application into $target (live keeps $current)..."
rm -rf "$target"
if ! NEXT_DIST_DIR="$target" npm run build; then
    echo "Build failed — the live site keeps running $current. Nothing was switched."
    exit 1
fi
# Keep the previous build's CSS and JS. Pages cached before this deploy, by
# Cloudflare or in a browser, still ask for them; without them those pages
# can't load their scripts (a 404 since the missing-file rule) until their
# cache refreshes, up to a day. File names carry a content hash, so old and new
# never clash. Copied before the switch and the pm2 restart, so the new server
# knows them; files untouched for 14 days are from builds no cached page still
# uses. As bkone's scripts/keep-static.sh.
if [ -d "$current/static" ] && [ -d "$target/static" ]; then
    kept=0
    while IFS= read -r f; do
        if [ ! -e "$target/static/$f" ]; then
            mkdir -p "$(dirname "$target/static/$f")"
            cp -p "$current/static/$f" "$target/static/$f"
            kept=$((kept + 1))
        fi
    done < <(cd "$current/static" && find . -type f)
    find "$target/static" -type f -mtime +14 -delete
    echo "Kept $kept files from the previous build ($current/static)"
fi
echo "$target" > .next-current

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
echo "Application is running on port 5400 (build folder $target)"
echo "Rollback: echo $current > .next-current && pm2 restart bkcenters"
echo ""
echo "To update data without rebuilding, run: npm run strapi-sync"
echo "Sitemap is dynamic: https://www.brahmakumaris.com/centers/sitemap.xml"

# Offer to clear Cloudflare's copy of /centers (asks y/N, 30 s; does nothing on a
# machine without the purge token — see scripts/bk-cf-purge.sh in the bkone repo).
if command -v bk-cf-purge >/dev/null; then bk-cf-purge /centers:5400; fi
