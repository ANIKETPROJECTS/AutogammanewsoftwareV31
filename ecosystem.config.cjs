// Fill these placeholders in the VPS-local copy only.
// Never commit this file after adding real credentials.
module.exports = {
  apps: [
    {
      name: 'autogarage-crmnew',
      script: 'dist/index.cjs',
      env: {
        NODE_ENV: 'production',
        PORT: 3004,

        // Required application credentials
        MONGODB_URI: 'mongodb://localhost:27017/autogarage_crm_new',
        SESSION_SECRET: 'ZWXk0h91TPFCHuMbu7IqcNxs2JpKiAqi27qGtmjDy5RQu3U1jMosYqh89S+GS6xWW4bliG/PGyhAEOjpiwuD6A==',

        // WhatsApp Cloud API
        WHATSAPP_ACCESS_TOKEN: 'EAAS0h8ZCJ7eIBTHKJIy6huNG0KLW7NdZAQ2fp76ZCrVS2UocjtCVbwSii6Flpe4O4ZAKS1p2S9Jkyhphm0EZBngOgJvnZBaLTnuya9fpHfCdxmsIyAQCaBgtF6eG7hRGEF8ZAyrXxPsHO7xUF1d8ENTgSZBP6RdqAyclLRDgiNLcVQPzPdQXBHkdE6V8pZAQVjAeQiNw4ZAXXcCKoleQ85WhCiLYskUSxZALBizejvBi18IHs9HSXJPXJdtFfVkZCwGZBZBNbmM4ZBZAZAKH4ZChQ90t3RW1xr8sXrtpdJBZB1IWB7XYyccovX5ubXhb4aIbixa7enGT7ZBvKkpEgXZB8xnoZD',
        WHATSAPP_PHONE_NUMBER_ID: '1216638684872283',
        WHATSAPP_BUSINESS_ACCOUNT_ID: '1389597003041842',
        AIRAVATA_API_BASE_URL: 'https://app.atwassup.com',
        AIRAVATA_API_KEY: 'aira_9d3550954b9f1aa4ff7b07c90c54d8dea3a0fd72',
        WHATSAPP_APP_SECRET: '1f4cbf1f33e3590b9bdc0cf8ae8ace99',
        WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'airavata_wh_2026',

        // Optional: set these only if the corresponding integrations are used.
        // AIRAVATA_INTEGRATION_SECRET: '',
        // QZ_CERTIFICATE: '',
        // QZ_PRIVATE_KEY: '',
        // CHROMIUM_PATH: '',
      },
    },
  ],
};