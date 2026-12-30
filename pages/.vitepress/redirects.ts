// Redirects for the pages moved when the documentation was split into Get started, Concepts, Deploy & Operate,
// Integrate and Reference, and moved again when each sidebar group became a folder. GitHub Pages cannot answer with
// a server redirect, so `config.ts` writes a script built from these maps into the pages an old URL lands on, and the
// script sends the browser on, keeping the anchor. An old path names the page's final path, never one it passed
// through.

// Old path → new path. A path names a page without its `.html`, and a folder's index with a trailing `/`.
export const redirects: Record<string, string> = {
  '/concepts/audience': '/concepts/clients/audience',
  '/concepts/authentication': '/concepts/authentication/',
  '/concepts/claim_access': '/concepts/claims/access',
  '/concepts/claim_kinds': '/concepts/claims/kinds',
  '/concepts/claims': '/concepts/claims/',
  '/concepts/client': '/concepts/clients/client',
  '/concepts/client_authorization': '/concepts/authorization/client_authorization',
  '/concepts/consent': '/concepts/authorization/consent',
  '/concepts/delegation': '/concepts/authorization/delegation',
  '/concepts/end-user_management': '/concepts/accounts/end-user_management',
  '/concepts/grant': '/concepts/grants/grant',
  '/concepts/interactive_flow': '/concepts/authentication/interactive_flow',
  '/concepts/invitation': '/concepts/accounts/invitation',
  '/concepts/scope': '/concepts/authorization/scope',
  '/concepts/tokens': '/concepts/grants/tokens',
  '/concepts/user_authorization': '/concepts/authorization/user_authorization',
  '/deploy/monitoring/': '/deploy/run/monitoring/',
  '/deploy/monitoring/conditions': '/deploy/run/monitoring/conditions',
  '/deploy/monitoring/logs': '/deploy/run/monitoring/logs',
  '/deploy/monitoring/metrics': '/deploy/run/monitoring/metrics',
  '/deploy/monitoring/traces': '/deploy/run/monitoring/traces',
  '/deploy/install/container_image': '/deploy/components',
  '/deploy/install/docker_compose': '/deploy/platforms/docker_compose',
  '/deploy/production/checklist': '/deploy/checklist',
  '/deploy/production/database': '/deploy/database/',
  '/deploy/production/first_administrator': '/deploy/run/first_administrator',
  '/deploy/production/reverse_proxy/': '/deploy/reverse_proxy/',
  '/deploy/production/reverse_proxy/nginx': '/deploy/reverse_proxy/nginx',
  '/deploy/production/secrets': '/deploy/secrets',
  '/documentation': '/getting-started/',
  '/functional/': '/concepts/',
  '/functional/audience': '/concepts/clients/audience',
  '/functional/authentication': '/concepts/authentication/',
  '/functional/branding': '/concepts/branding',
  '/functional/claim_access': '/concepts/claims/access',
  '/functional/claim_kinds': '/concepts/claims/kinds',
  '/functional/claims': '/concepts/claims/',
  '/functional/client': '/concepts/clients/client',
  '/functional/client_authorization': '/concepts/authorization/client_authorization',
  '/functional/consent': '/concepts/authorization/consent',
  '/functional/delegation': '/concepts/authorization/delegation',
  '/functional/end-user_management': '/concepts/accounts/end-user_management',
  '/functional/grant': '/concepts/grants/grant',
  '/functional/how_it_works': '/getting-started/how_it_works',
  '/functional/interactive_flow': '/concepts/authentication/interactive_flow',
  '/functional/invitation': '/concepts/accounts/invitation',
  '/functional/scope': '/concepts/authorization/scope',
  '/functional/tokens': '/concepts/grants/tokens',
  '/functional/user_authorization': '/concepts/authorization/user_authorization',
  '/integrate/authorization_webhook': '/integrate/beyond_sign_in/authorization_webhook',
  '/integrate/testcontainers/': '/integrate/test/testcontainers/',
  '/integrate/testcontainers/admin': '/integrate/test/testcontainers/admin',
  '/integrate/testcontainers/clients': '/integrate/test/testcontainers/clients',
  '/integrate/testcontainers/configuration': '/integrate/test/testcontainers/configuration',
  '/integrate/testcontainers/getting_started': '/integrate/test/testcontainers/getting_started',
  '/integrate/testcontainers/interactive_flow': '/integrate/test/testcontainers/interactive_flow',
  '/integrate/testcontainers/invitation': '/integrate/test/testcontainers/invitation',
  '/integrate/testcontainers/mfa': '/integrate/test/testcontainers/mfa',
  '/integrate/testcontainers/server_initiated_flows': '/integrate/test/testcontainers/server_initiated_flows',
  '/technical/': '/reference/',
  '/technical/api/': '/reference/api/',
  '/technical/api/admin': '/reference/api/admin',
  '/technical/api/client': '/reference/api/client',
  '/technical/api/collections': '/reference/api/collections',
  '/technical/api/flow': '/reference/api/flow',
  '/technical/authorization_webhook': '/integrate/beyond_sign_in/authorization_webhook',
  '/technical/branding_assets': '/reference/branding_assets',
  '/technical/configuration/': '/reference/configuration/',
  '/technical/configuration/admin': '/reference/configuration/admin',
  '/technical/configuration/advanced': '/reference/configuration/advanced',
  '/technical/configuration/audience': '/reference/configuration/audience',
  '/technical/configuration/authorization': '/reference/configuration/authorization',
  '/technical/configuration/claim': '/reference/configuration/claim',
  '/technical/configuration/client': '/reference/configuration/client',
  '/technical/configuration/cors': '/reference/configuration/cors',
  '/technical/configuration/database': '/reference/configuration/database',
  '/technical/configuration/environments': '/reference/configuration/environments',
  '/technical/configuration/invitation': '/reference/configuration/invitation',
  '/technical/configuration/mail': '/reference/configuration/mail',
  '/technical/configuration/provider': '/reference/configuration/provider',
  '/technical/configuration/receiver': '/reference/configuration/receiver',
  '/technical/configuration/scope': '/reference/configuration/scope',
  '/technical/configuration/security-context': '/reference/configuration/security-context',
  '/technical/configuration/ui': '/reference/configuration/ui',
  '/technical/expressions/': '/reference/expressions/',
  '/technical/expressions/functions': '/reference/expressions/functions',
  '/technical/monitoring/': '/deploy/run/monitoring/',
  '/technical/monitoring/conditions': '/deploy/run/monitoring/conditions',
  '/technical/monitoring/logs': '/deploy/run/monitoring/logs',
  '/technical/monitoring/metrics': '/deploy/run/monitoring/metrics',
  '/technical/monitoring/traces': '/deploy/run/monitoring/traces',
  '/technical/oauth2_compatibility': '/reference/oauth2_compatibility',
  '/technical/security': '/reference/security',
  '/technical/well-known_providers': '/reference/well-known_providers',
  '/testcontainers/': '/integrate/test/testcontainers/',
  '/testcontainers/admin': '/integrate/test/testcontainers/admin',
  '/testcontainers/clients': '/integrate/test/testcontainers/clients',
  '/testcontainers/configuration': '/integrate/test/testcontainers/configuration',
  '/testcontainers/getting_started': '/integrate/test/testcontainers/getting_started',
  '/testcontainers/interactive_flow': '/integrate/test/testcontainers/interactive_flow',
  '/testcontainers/invitation': '/integrate/test/testcontainers/invitation',
  '/testcontainers/mfa': '/integrate/test/testcontainers/mfa',
  '/testcontainers/server_initiated_flows': '/integrate/test/testcontainers/server_initiated_flows',
}

// The anchors of the pages whose steps changed when they moved, or since, old path → old anchor → the new path and
// anchor it sends a link to. An anchor not listed here is kept as it is, on the page `redirects` names.
export const anchorRedirects: Record<string, Record<string, string>> = {
  '/deploy/install/container_image': {
    '_1-pick-the-image': '/deploy/components#_1-the-server',
    '_2-open-the-port': '/deploy/components#_1-the-server',
    '_3-pass-the-configuration': '/deploy/components#_1-the-server',
    '_4-keep-the-database-not-the-container': '/deploy/components#_1-the-server',
    '_5-check-that-it-started': '/deploy/checklist#_10-check-the-deployment',
  },
  '/deploy/install/docker_compose': {
    '_1-create-a-directory-and-the-database-password':
      '/deploy/platforms/docker_compose#_1-create-a-directory-and-the-secrets-file',
    '_2-write-the-configuration':
      '/deploy/platforms/docker_compose#_2-connect-the-configuration-to-the-compose-database',
    '_3-write-the-compose-file': '/deploy/platforms/docker_compose#_3-write-the-compose-file',
    '_4-start-it': '/deploy/platforms/docker_compose#_4-start-it',
    '_5-check-that-the-server-answers': '/deploy/platforms/docker_compose#_5-check-the-deployment',
  },
  '/deploy/production/checklist': {
    '_3-connect-the-database': '/deploy/checklist#_4-connect-the-database',
    '_4-give-your-users-a-way-to-sign-in': '/deploy/checklist#_5-give-your-users-a-way-to-sign-in',
    '_5-register-your-applications': '/deploy/checklist#_6-register-your-applications',
    '_6-name-the-reverse-proxy-in-front': '/deploy/checklist#_7-name-the-reverse-proxy-in-front',
    '_7-connect-a-mail-server-if-sympauthy-sends-mail':
      '/deploy/checklist#_8-connect-a-mail-server-if-sympauthy-sends-mail',
    '_8-move-the-secrets-out-of-the-file': '/deploy/checklist#_9-move-the-secrets-out-of-the-file',
    '_9-check-the-deployment': '/deploy/checklist#_10-check-the-deployment',
  },
  '/deploy/production/reverse_proxy/': {
    '_2-terminate-tls-at-the-proxy': '/deploy/reverse_proxy/#_2-choose-where-tls-ends',
  },
  '/deploy/production/reverse_proxy/nginx': {
    '_2-name-nginx-to-sympauthy': '/deploy/reverse_proxy/nginx#_3-name-nginx-to-sympauthy',
    '_3-check-it-through-your-public-url': '/deploy/reverse_proxy/nginx#_4-check-it-through-your-public-url',
  },
}

// The anchors of the pages whose steps were renumbered without the page moving, path → old anchor → new anchor. An
// old link lands on the page itself rather than on the 404 page, so the page carries the script that sends it on.
export const renumberedAnchors: Record<string, Record<string, string>> = {
  '/deploy/platforms/docker_compose': {
    '_3-copy-the-build-you-deploy': '_3-write-the-compose-file',
    '_4-write-the-compose-file': '_3-write-the-compose-file',
    '_5-start-it': '_4-start-it',
    '_6-check-the-deployment': '_5-check-the-deployment',
  },
  '/deploy/tls/cert_manager': {
    '_1-issue-the-certificate': '_1-have-the-chart-issue-the-certificate',
    '_2-mount-the-secret-as-a-directory': '_1-have-the-chart-issue-the-certificate',
    '_3-configure-the-server': '_1-have-the-chart-issue-the-certificate',
    '_4-probe-over-https': '_1-have-the-chart-issue-the-certificate',
    '_5-check-a-renewal': '_2-check-a-renewal',
  },
}

// The guide that was the index of `/getting-started/` moved to `/getting-started/run_locally`, and a new page took
// its path, so only a link to one of the guide's anchors can be told apart and sent on. These are the anchors the
// guide had when it moved; a link written since names the new path.
export const gettingStartedAnchors = [
  'getting-started', 'requirements', 'windows', 'macos', 'linux', 'ubuntu-debian', 'fedora-rhel-centos', 'arch-linux',
  'other-distributions', 'running-postgresql-and-preparing-the-database', 'running-sympauthy-locally',
  'running-sympauthy', 'breaking-down-the-command', 'configure-the-database', 'configure-the-authorization-server',
  'enable-the-admin-ui', 'test-your-sympauthy-instance', 'cleanup',
]

// The scripts are written as plain strings, so what the browser runs is exactly what is written here.

// For 404.html: an old path is sent to its new one, an anchor its steps renamed to the step it became, and the old
// guide's anchors written on `/getting-started.html`, a path that no longer exists, are sent on to the guide.
export function notFoundRedirectScript(): string {
  return `(function (paths, anchorPaths, anchors) {
  var path = location.pathname.replace(/\\.html$/, '').replace(/\\/index$/, '/');
  var hash = location.hash.slice(1);
  var own = Object.prototype.hasOwnProperty;
  var moved = own.call(anchorPaths, path) && own.call(anchorPaths[path], hash) && anchorPaths[path][hash];
  if (moved) {
    var at = moved.indexOf('#');
    location.replace(moved.slice(0, at) + location.search + moved.slice(at));
    return;
  }
  var target = paths[path] || paths[path + '/'];
  if (!target && path.replace(/\\/$/, '') === '/getting-started' && anchors.indexOf(hash) >= 0) {
    target = '/getting-started/run_locally';
  }
  if (target) location.replace(target + location.search + location.hash);
})(${JSON.stringify(redirects)}, ${JSON.stringify(anchorRedirects)}, ${JSON.stringify(gettingStartedAnchors)});`
}

// For getting-started/index.html: a link to one of the old guide's anchors is sent on to the guide.
export function gettingStartedRedirectScript(): string {
  return `(function (anchors) {
  if (anchors.indexOf(location.hash.slice(1)) >= 0) {
    location.replace('/getting-started/run_locally' + location.search + location.hash);
  }
})(${JSON.stringify(gettingStartedAnchors)});`
}

// For a page of `renumberedAnchors`, named by its source file such as `deploy/platforms/docker_compose.md`: an old
// anchor is replaced by the step it became, before the page reads it. Any other page gets no script.
export function renumberedAnchorsRedirectScript(page: string): string | undefined {
  const anchors = renumberedAnchors['/' + page.replace(/\.md$/, '').replace(/(^|\/)index$/, '$1')]
  if (!anchors) return undefined
  return `(function (anchors) {
  var hash = location.hash.slice(1);
  if (Object.prototype.hasOwnProperty.call(anchors, hash)) {
    history.replaceState(history.state, '', location.pathname + location.search + '#' + anchors[hash]);
  }
})(${JSON.stringify(anchors)});`
}
