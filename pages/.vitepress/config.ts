import { defineConfig } from 'vitepress'
import { sympauthyCodeTheme } from './code-theme.ts'
import { gettingStartedRedirectScript, notFoundRedirectScript, renumberedAnchorsRedirectScript } from './redirects.ts'
import { checkVersionsReplaced, replaceVersions } from './versions.ts'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "SympAuthy",
  description: "Documentation site",
  base: '/',
  head: [
    ['link', { rel: 'icon', href: '/favicon.ico', sizes: '32x32' }],
    ['link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#7B1E3A' }]
  ],
  // The guides by kind of application are linked from /integrate/plan before they are written.
  ignoreDeadLinks: [/^\/integrate\/applications\//],
  markdown: {
    theme: { light: sympauthyCodeTheme, dark: sympauthyCodeTheme },
    config: replaceVersions
  },
  // An old URL lands on the 404 page, or on the new page at /getting-started/: send it on to where its page moved. An
  // old anchor of a page whose steps were renumbered lands on that page: send it on to the step it became. A page
  // gets every script that applies to it.
  transformHtml(code, id, { page }) {
    checkVersionsReplaced(code, page)
    const scripts = [
      id.endsWith('/404.html') ? notFoundRedirectScript() : undefined,
      id.endsWith('/getting-started/index.html') ? gettingStartedRedirectScript() : undefined,
      renumberedAnchorsRedirectScript(page),
    ].filter((script) => script !== undefined)
    if (scripts.length > 0) {
      return code.replace('<head>', `<head>${scripts.map((script) => `<script>${script}</script>`).join('')}`)
    }
  },
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    logo: { src: '/logo.svg', alt: '' },
    siteTitle: 'Symp<span class="wordmark-strong">Authy</span>',

    nav: [
      { text: 'Get started', link: '/getting-started/', activeMatch: '^/getting-started/' },
      { text: 'Concepts', link: '/concepts/', activeMatch: '^/concepts/' },
      { text: 'Deploy &amp; Operate', link: '/deploy/', activeMatch: '^/deploy/' },
      { text: 'Integrate', link: '/integrate/', activeMatch: '^/integrate/' },
      { text: 'Reference', link: '/reference/', activeMatch: '^/reference/' }
    ],

    sidebar: {
      '/getting-started/': [
        {
          text: 'Get started',
          items: [
            { text: 'Pick your path', link: '/getting-started/' },
            { text: 'Run locally', link: '/getting-started/run_locally' },
            { text: 'How it works', link: '/getting-started/how_it_works' }
          ]
        }
      ],
      '/concepts/': [
        {
          text: 'Concepts',
          items: [
            { text: 'Overview', link: '/concepts/' },
            {
              text: 'Clients &amp; Audiences',
              collapsed: false,
              items: [
                { text: 'Audience', link: '/concepts/clients/audience' },
                { text: 'Client', link: '/concepts/clients/client' },
              ]
            },
            {
              text: 'Authentication',
              collapsed: false,
              items: [
                { text: 'Authentication', link: '/concepts/authentication/' },
                { text: 'Interactive Flow', link: '/concepts/authentication/interactive_flow' },
              ]
            },
            {
              text: 'User Accounts',
              collapsed: false,
              items: [
                { text: 'Invitation', link: '/concepts/accounts/invitation' },
                { text: 'End-User Management', link: '/concepts/accounts/end-user_management' },
              ]
            },
            {
              text: 'Authorization',
              collapsed: false,
              items: [
                { text: 'Scopes', link: '/concepts/authorization/scope' },
                { text: 'Consent', link: '/concepts/authorization/consent' },
                { text: 'User Authorization', link: '/concepts/authorization/user_authorization' },
                { text: 'Client Authorization', link: '/concepts/authorization/client_authorization' },
                { text: 'Delegation', link: '/concepts/authorization/delegation' },
              ]
            },
            {
              text: 'Claims',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/concepts/claims/' },
                { text: 'Kinds of claims', link: '/concepts/claims/kinds' },
                { text: 'Access Control', link: '/concepts/claims/access' },
              ]
            },
            {
              text: 'Grants &amp; Tokens',
              collapsed: false,
              items: [
                { text: 'Grant', link: '/concepts/grants/grant' },
                { text: 'Tokens', link: '/concepts/grants/tokens' },
              ]
            },
            { text: 'Branding', link: '/concepts/branding' },
          ]
        }
      ],
      '/deploy/': [
        {
          text: 'Deploy &amp; Operate',
          items: [
            { text: 'Overview', link: '/deploy/' },
            { text: 'What a deployment is made of', link: '/deploy/components' },
            { text: 'Production checklist', link: '/deploy/checklist' },
            { text: 'Secrets', link: '/deploy/secrets' },
          ]
        },
        {
          text: 'Database',
          items: [
            { text: 'Prepare the database', link: '/deploy/database/' },
            { text: 'PostgreSQL', link: '/deploy/database/postgresql' },
          ]
        },
        {
          text: 'Reverse proxy',
          items: [
            { text: 'Put a proxy in front', link: '/deploy/reverse_proxy/' },
            { text: 'nginx', link: '/deploy/reverse_proxy/nginx' },
          ]
        },
        {
          text: 'TLS at the server',
          items: [
            { text: 'Serve HTTPS', link: '/deploy/tls/' },
            { text: 'cert-manager', link: '/deploy/tls/cert_manager' },
          ]
        },
        {
          text: 'Deploy',
          items: [
            { text: 'Docker Compose', link: '/deploy/platforms/docker_compose' },
            { text: 'Kubernetes', link: '/deploy/platforms/kubernetes' },
          ]
        },
        {
          text: 'Run',
          items: [
            { text: 'First administrator', link: '/deploy/run/first_administrator' },
            {
              text: 'Monitoring',
              link: '/deploy/run/monitoring/',
              collapsed: false,
              items: [
                { text: 'Logs', link: '/deploy/run/monitoring/logs' },
                { text: 'Conditions', link: '/deploy/run/monitoring/conditions' },
                { text: 'Metrics', link: '/deploy/run/monitoring/metrics' },
                { text: 'Traces', link: '/deploy/run/monitoring/traces' },
              ]
            },
          ]
        }
      ],
      '/integrate/': [
        {
          text: 'Integrate',
          items: [
            { text: 'Overview', link: '/integrate/' },
            { text: 'Plan your integration', link: '/integrate/plan' },
          ]
        },
        {
          text: 'By kind of application',
          items: [
            { text: 'Protect an API', link: '/integrate/applications/api' },
          ]
        },
        {
          text: 'Libraries',
          items: [
            { text: 'Any OpenID Connect library', link: '/integrate/libraries/' },
            { text: 'Micronaut Security', link: '/integrate/libraries/micronaut_security' },
            { text: 'oidc-client-ts', link: '/integrate/libraries/oidc_client_ts' },
          ]
        },
        {
          text: 'Beyond sign-in',
          items: [
            { text: 'Authorization Webhook', link: '/integrate/beyond_sign_in/authorization_webhook' },
            { text: 'Sign your users out', link: '/integrate/beyond_sign_in/sign_out' },
            { text: 'Security Events', link: '/integrate/beyond_sign_in/security_events' },
            { text: 'Client API', link: '/integrate/beyond_sign_in/client_api' },
          ]
        },
        {
          text: 'Test',
          items: [
            { text: 'Testcontainers', link: '/integrate/test/testcontainers/' },
            { text: 'Getting started', link: '/integrate/test/testcontainers/getting_started' },
            { text: 'Configuration', link: '/integrate/test/testcontainers/configuration' },
            {
              text: 'Interactive Flow',
              link: '/integrate/test/testcontainers/interactive_flow',
              collapsed: false,
              items: [
                { text: 'Server-initiated Flows', link: '/integrate/test/testcontainers/server_initiated_flows' },
              ]
            },
            { text: 'Clients', link: '/integrate/test/testcontainers/clients' },
            { text: 'Multi-factor Authentication', link: '/integrate/test/testcontainers/mfa' },
            { text: 'Invitation', link: '/integrate/test/testcontainers/invitation' },
            { text: 'Admin API', link: '/integrate/test/testcontainers/admin' },
          ]
        }
      ],
      '/reference/': [
        {
          text: 'Reference',
          items: [
            { text: 'Overview', link: '/reference/' },
            {
              text: 'Configuration',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/reference/configuration/' },
                { text: 'Environments', link: '/reference/configuration/environments' },
                { text: 'Database', link: '/reference/configuration/database' },
                { text: 'Mail', link: '/reference/configuration/mail' },
                { text: 'Admin', link: '/reference/configuration/admin' },
                { text: 'UI', link: '/reference/configuration/ui' },
                { text: 'Client', link: '/reference/configuration/client' },
                { text: 'Audience', link: '/reference/configuration/audience' },
                { text: 'Authorization', link: '/reference/configuration/authorization' },
                { text: 'Invitation', link: '/reference/configuration/invitation' },
                { text: 'Provider', link: '/reference/configuration/provider' },
                { text: 'Receiver', link: '/reference/configuration/receiver' },
                { text: 'Claim', link: '/reference/configuration/claim' },
                { text: 'Scope', link: '/reference/configuration/scope' },
                { text: 'CORS', link: '/reference/configuration/cors' },
                { text: 'Server', link: '/reference/configuration/server' },
                { text: 'Security Context', link: '/reference/configuration/security-context' },
                { text: 'Advanced', link: '/reference/configuration/advanced' },
              ]
            },
            { text: 'OAuth 2.1 & OpenID Compatibility Matrix', link: '/reference/oauth2_compatibility' },
            {
              text: 'API',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/reference/api/' },
                { text: 'Flow API', link: '/reference/api/flow' },
                { text: 'Client API', link: '/reference/api/client' },
                { text: 'Admin API', link: '/reference/api/admin' },
                { text: 'Collections', link: '/reference/api/collections' },
              ]
            },
            { text: 'Branding Assets', link: '/reference/branding_assets' },
            {
              text: 'Expressions',
              link: '/reference/expressions/',
              collapsed: false,
              items: [
                { text: 'Functions', link: '/reference/expressions/functions' },
              ]
            },
            { text: 'Well-known Providers', link: '/reference/well-known_providers' },
            { text: 'Security', link: '/reference/security' },
          ]
        }
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/sympauthy' }
    ]
  }
})
