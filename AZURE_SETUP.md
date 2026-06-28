# Azure Deployment Guide (Zero-Cost Architecture)

Follow this 3-minute guide to connect your repository to Azure Static Web Apps and enable automated Android APK building & hosting at **$0.00/month**.

---

## Step 1: Create an Azure Static Web App (Free Tier)

1. Log into the [Azure Portal](https://portal.azure.com/).
2. Click **Create a resource** and search for **Static Web App**.
3. Fill in the basics:
   - **Subscription**: Select your active subscription.
   - **Resource Group**: Click *Create new* (e.g., `we-outside-rg`).
   - **Name**: `we-outside-app` (or your preferred name).
   - **Plan type**: Select **Free (For hobby or personal projects)**.
   - **Deployment details**: Select **Other** (since we are using our custom GitHub Actions APK build workflow rather than the standard web auto-detect).
4. Click **Review + create**, then click **Create**.

---

## Step 2: Retrieve Your Azure Deployment Token

1. Once the resource deployment completes, click **Go to resource**.
2. On the Overview page of your Static Web App, click **Manage deployment token** (top menu bar).
3. Copy the token value to your clipboard.

---

## Step 3: Add Secrets to GitHub

To allow GitHub Actions to build your Android APK with live Supabase credentials and deploy the landing page to Azure, configure the repository secrets:

1. Open your repository on **GitHub**.
2. Go to **Settings** > **Secrets and variables** > **Actions**.
3. Click **New repository secret** and add the following 3 secrets:

| Secret Name | Value | Description |
| :--- | :--- | :--- |
| `AZURE_STATIC_WEB_APPS_API_TOKEN` | *Paste token from Step 2* | Authorizes GitHub to deploy to Azure |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://your-supabase-url.supabase.co` | Your Supabase Project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `eyJhbGciOi...` | Your Supabase Anonymous API Key |

---

## Step 4: Trigger Your First Release!

1. Push your changes to the `main` branch:
   ```bash
   git add .
   git commit -m "Deploy: configure Azure Static Web Apps and APK CI/CD pipeline"
   git push origin main
   ```
2. Go to the **Actions** tab in your GitHub repository to watch the `Build APK & Deploy Landing Page` workflow run.
3. In ~10–12 minutes, the pipeline will:
   - Compile the signed Android release APK (`we-outside.apk`).
   - Place it into `landing/downloads/we-outside.apk`.
   - Publish the landing page and APK download direct link to your live Azure URL!

---

## How Users Download the App

Once deployed, visit your Azure URL (found on the Static Web App Overview page, e.g., `https://<random-name>.azurestaticapps.net`).
- Clicking **Get App** on Android or Desktop directly downloads `we-outside.apk`.
- Users simply open the downloaded file on their Android device to install!
