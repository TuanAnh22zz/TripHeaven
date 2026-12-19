/* Optional Chrome smoke test. Called by ai-tour-integration.cjs against that run's fixture data. */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdirSync, openSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

async function browserCheck({
  repository,
  temp,
  api,
  token,
  tourId,
  startDate,
  completeJob,
}) {
  const children = [];
  const log = openSync(join(temp, 'browser.log'), 'w');
  let socket;
  let lastBrowserState = '';
  const browserErrors = [];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(read, message, attempts = 360) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const value = await read().catch(() => false);
      if (value) return value;
      await sleep(125);
    }
    throw new Error(
      [message, lastBrowserState, ...browserErrors.slice(-6)]
        .filter(Boolean)
        .join('\n'),
    );
  }

  try {
    const origin = 'http://localhost:5175';
    const vite = spawn(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `import { createServer } from 'vite';
        const server = await createServer({
          cacheDir: process.argv[1],
          server: {
            host: 'localhost', port: 5175, strictPort: true,
            fs: { allow: [process.cwd(), process.argv[1]] },
          },
        });
        await server.listen();
        server.printUrls();`,
        join(temp, 'vite-cache'),
      ],
      {
        cwd: repository,
        env: { ...process.env, VITE_API_URL: api },
        stdio: ['ignore', log, log],
      },
    );
    children.push(vite);
    await until(
      async () => (await fetch(origin + '/ai-tours')).ok,
      'Vite did not start on the test origin',
    );

    const profile = join(temp, 'chrome');
    const chrome = spawn(
      process.env.AI_TOUR_TEST_CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--disable-background-networking',
        '--no-default-browser-check',
        '--no-first-run',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        'about:blank',
      ],
      { stdio: ['ignore', log, log] },
    );
    children.push(chrome);
    const port = await until(
      async () =>
        readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(
          '\n',
        )[0],
      'Chrome DevTools did not start',
    );
    const tab = await until(
      async () =>
        (
          await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
        ).find((entry) => entry.type === 'page'),
      'Chrome did not open a test tab',
    );
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let count = 0;
    const pending = new Map();
    const requests = new Map();
    socket.addEventListener('message', ({ data }) => {
      const { id, result, error, method, params } = JSON.parse(data);
      if (method === 'Runtime.exceptionThrown') {
        const details = params.exceptionDetails;
        browserErrors.push(details.exception?.description || details.text);
      }
      if (
        method === 'Network.responseReceived' &&
        params.response.status >= 400
      ) {
        browserErrors.push(params.response.status + ' ' + params.response.url);
      }
      if (method === 'Network.requestWillBeSent') {
        requests.set(params.requestId, params.request.url);
      }
      if (method === 'Network.loadingFailed' && !params.canceled) {
        browserErrors.push(
          params.errorText + ' ' + requests.get(params.requestId),
        );
      }
      if (
        method === 'Network.loadingFinished' ||
        method === 'Network.loadingFailed'
      ) {
        requests.delete(params.requestId);
      }
      const request = pending.get(id);
      if (!request) return;
      pending.delete(id);
      if (error) request.reject(error);
      else request.resolve(result);
    });
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = ++count;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    const page = async (expression) => {
      const result = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (result.exceptionDetails) {
        const details = result.exceptionDetails;
        throw new Error(details.exception?.description || details.text);
      }
      return result.result.value;
    };
    const visible = (text) =>
      until(async () => {
        const body = await page(
          '({ href: location.href, text: document.body?.innerText || "" })',
        );
        lastBrowserState = body.href + ' · ' + body.text.slice(0, 600);
        return body.text.includes(text);
      }, 'Missing browser text: ' + text);
    const button = (label) =>
      'Array.from(document.querySelectorAll("button")).find(e => e.textContent.trim() === ' +
      JSON.stringify(label) +
      ')';
    const click = async (label) => page(button(label) + '.click(); true');
    const reload = async () => {
      const previousDocument = await page('performance.timeOrigin');
      await send('Page.reload');
      await until(
        async () => (await page('performance.timeOrigin')) !== previousDocument,
        'Chrome did not finish navigating to a fresh document',
      );
    };
    const fill = (label, value) =>
      page(`(() => {
      const label = [...document.querySelectorAll('main form label')].find((node) => node.textContent.startsWith(${JSON.stringify(label)}));
      const field = label.querySelector('input,select');
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      return field.value;
    })()`);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source:
        'localStorage.setItem("token", ' +
        JSON.stringify(token) +
        '); localStorage.setItem("user", JSON.stringify({user_id:1,username:"fixture-a",email:"a@example.test"}));',
    });

    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 980,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Page.navigate', { url: origin + '/ai-tours' });
    await until(
      async () => {
        const body = await page('document.body?.innerText || ""');
        lastBrowserState =
          body.slice(0, 600) ||
          'Pending browser requests: ' +
            [...requests.values()].slice(-6).join(', ');
        return body.includes('Lên lịch chuyến đi theo cách của bạn');
      },
      'AI Tour Builder landing page did not render',
      720,
    );
    await visible('Đà Nẵng');
    await click('Tour');
    assert.equal(
      await page(
        'document.querySelector("#tour-navigation-links a").getAttribute("href")',
      ),
      '/destination',
    );
    await page(button('Tour') + '.focus(); true');
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
    assert.equal(
      await page(button('Tour') + '.getAttribute("aria-expanded")'),
      'false',
    );

    const screenshot = async (name) => {
      const dir = process.env.AI_TOUR_TEST_SCREENSHOTS_DIR;
      if (!dir) return;
      mkdirSync(dir, { recursive: true });
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(dir, name + '.png'), Buffer.from(shot.data, 'base64'));
    };
    const checkViewport = async () => {
      const viewport = await page(
        '({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth })',
      );
      assert.ok(
        viewport.document <= viewport.viewport + 1,
        'Horizontal page overflow: ' + JSON.stringify(viewport),
      );
    };
    await send('Page.navigate', {
      url: origin + '/ai-tours/new?destination=1',
    });
    await visible('Lên lịch cùng TripHeaven');
    await visible('Tóm tắt chuyến đi');
    assert.ok(
      await page(
        `document.querySelector("aside[aria-label='Tóm tắt chuyến đi']").offsetWidth > 0`,
      ),
    );
    const message = 'Từ TP.HCM tới Đà Nẵng 1 ngày, 2 người lớn, không có trẻ em, ngân sách 4 triệu.';
    await page(`(() => {
      const field = document.querySelector('main textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, ${JSON.stringify(message)});
      field.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await click('Gửi');
    await visible('Mình đã cập nhật tóm tắt chuyến đi.');
    await until(
      () => page("new URLSearchParams(location.search).has('conversation')"),
      'Conversation URL was not recorded',
    );
    await screenshot('tour-builder-desktop');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 820,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await checkViewport();
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await reload();
    await visible('Mình đã cập nhật tóm tắt chuyến đi.');
    await click('Chỉnh thông tin');
    const bounds = await page(
      'document.querySelector("input[name=startDate]").getBoundingClientRect().toJSON()',
    );
    assert.ok(bounds.width > 0 && bounds.right <= 391, JSON.stringify(bounds));
    await checkViewport();
    assert.equal(await page('document.querySelector("input[name=departure]").value'), 'TP.HCM');
    await fill('Ngày đi', startDate);
    await fill('Ngày về', startDate);
    await fill('Số ngày nếu chưa chọn ngày về', '');
    await fill('Phương tiện', 'CAR');
    await fill('Cách tính ngân sách', 'PER_PERSON');
    await click('Lưu thông tin');
    await visible('Xác nhận tạo tour');
    await reload();
    await visible('Xác nhận tạo tour');
    await page('document.querySelector("main [role=log]").scrollIntoView({ block: "center" }); true');
    await screenshot('tour-builder-mobile');
    await click('Xác nhận tạo tour');
    const browserJobId = await until(
      () => page('location.pathname.match(/^\\/ai-tours\\/jobs\\/(.+)$/)?.[1]'),
      'Form did not open the actual generation job',
    );
    await visible('Hủy yêu cầu');
    await reload();
    await visible('Hủy yêu cầu');
    await completeJob(browserJobId);
    await visible('Xem lịch trình');
    assert.ok(await page('document.querySelector("main progress").value > 0'));
    await checkViewport();
    await page(
      'document.querySelector("main h1").scrollIntoView({ block: "center" }); true',
    );
    await screenshot('tour-studio-mobile');

    await send('Page.navigate', { url: origin + '/ai-tours/' + tourId });
    await visible('Chi phí đã có');
    await visible('Dữ liệu minh họa');
    await click('Chỉnh sửa');
    await visible('Thêm hoạt động');
    await click('Hủy sửa');
    await click('Ngày 2');
    await visible('Thời gian tự do');
    await send('Page.navigate', { url: origin + '/my-ai-tours' });
    await visible('Chuyến biển gia đình');
    console.log(
      'PASS: Chrome 1440px, 820px and 390px, keyboard navigation, conversation persistence, manual draft edits, explicit confirmation, generation reload, editor and account list.',
    );
  } finally {
    socket?.close();
    children.reverse().forEach((child) => child.kill());
  }
}

module.exports = { browserCheck };
