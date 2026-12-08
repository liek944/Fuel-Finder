import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

describe('owner-app smoke render', () => {
  let server;
  let App;
  let OwnerThemeProvider;

  before(async () => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
    };

    server = await createServer({
      root: process.cwd(),
      server: { middlewareMode: true },
      appType: 'custom',
      logLevel: 'error',
      ssr: {
        resolve: {
          conditions: ['module-sync', 'import', 'node', 'default'],
          externalConditions: ['module-sync', 'import', 'node', 'default'],
        },
      },
    });

    ({ default: App } = await server.ssrLoadModule('/src/App.tsx'));
    ({ OwnerThemeProvider } = await server.ssrLoadModule('/src/contexts/OwnerThemeContext.tsx'));
  });

  after(async () => {
    await server?.close();
  });

  const renderRoute = (initialEntry) =>
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(OwnerThemeProvider, null, React.createElement(App))
      )
    );

  it('renders OwnerLogin on /', () => {
    const html = renderRoute('/');
    assert.match(html, /Fuel Finder Owner/i);
    assert.match(html, /Email Link/i);
    assert.match(html, /API Key/i);
  });

  it('renders OwnerLogin on /owner/login', () => {
    const html = renderRoute('/owner/login');
    assert.match(html, /Send Sign-in Link/i);
  });

  it('renders OwnerMagicLinkVerify on /owner/verify/:token', () => {
    const html = renderRoute('/owner/verify/test-token');
    assert.match(html, /Owner Portal/i);
    assert.match(html, /Verifying/i);
  });

  it('handles unknown routes without crashing', () => {
    const html = renderRoute('/non-existent-route');
    assert.equal(typeof html, 'string');
  });
});
