#!/bin/bash
set -euo pipefail
node src/init-db.js
node src/seed-employees.js
node src/create-admin.js
