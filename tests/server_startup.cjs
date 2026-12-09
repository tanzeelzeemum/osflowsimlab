'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createServer } = require('node:net');
const path = require('node:path');

assert(process.argv.length === 3, 'Usage: node server_startup.cjs <osflow_server executable>');
const executable = path.resolve(process.argv[2]);
const environment = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !/^(PORT|OSFLOW_HOST)$/i.test(key)));

function serverOptions(overrides) {
    return { env: { ...environment, ...overrides }, windowsHide: true };
}

function expectExit(args, overrides, code, message) {
    const result = spawnSync(executable, args, { ...serverOptions(overrides), encoding: 'utf8', timeout: 5000 });
    if (result.error) throw result.error;
    assert.equal(result.status, code, result.stderr);
    assert.match(result.stdout + result.stderr, message);
}

function freePort() {
    return new Promise((resolve, reject) => {
        const probe = createServer();
        probe.once('error', reject);
        probe.listen(0, '127.0.0.1', () => {
            const port = probe.address().port;
            probe.close(error => error ? reject(error) : resolve(port));
        });
    });
}

async function checkListener(label, args, overrides, host, port) {
    const child = spawn(executable, args, { ...serverOptions(overrides), stdio: ['ignore', 'pipe', 'pipe'] });
    const exited = new Promise(resolve => child.once('close', resolve));
    try {
        await new Promise((resolve, reject) => {
            let stdout = '';
            let stderr = '';
            const expected = 'listening at http://' + host + ':' + port + '\n';
            const timeout = setTimeout(() => reject(Error(label + ' did not start. ' + stderr)), 6000);
            child.stdout.on('data', chunk => {
                stdout += String(chunk);
                if (stdout.replaceAll('\r', '').includes(expected)) {
                    clearTimeout(timeout);
                    resolve();
                }
            });
            child.stderr.on('data', chunk => { stderr += String(chunk); });
            child.once('error', error => { clearTimeout(timeout); reject(error); });
            child.once('close', code => {
                clearTimeout(timeout);
                reject(Error(label + ' exited with status ' + code + '. ' + stderr));
            });
        });
        const response = await fetch('http://127.0.0.1:' + port + '/api/health', {
            signal: AbortSignal.timeout(5000)
        });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { status: 'ok', application: 'OSFlow', api_version: '1.0' });
        console.log('PASS ' + label + ' ' + host + ':' + port);
    } finally {
        child.kill();
        await exited;
    }
}

async function verify() {
    expectExit(['--help'], { PORT: 'invalid' }, 0, /--port overrides PORT/);
    expectExit(['--port', '0'], {}, 1, /Usage/);
    for (const port of ['0', '65536', 'abc', '8080extra']) {
        expectExit([], { PORT: port }, 1, /PORT must be an integer from 1 to 65535/);
    }
    expectExit([], { OSFLOW_HOST: 'localhost' }, 1, /OSFLOW_HOST must be 127\.0\.0\.1 or 0\.0\.0\.0/);
    console.log('PASS help, invalid CLI port, four invalid PORT values and invalid host');
    await checkListener('default startup', [], {}, '127.0.0.1', 8080);
    const environmentPort = await freePort();
    await checkListener('PORT override with the default host', [], { PORT: String(environmentPort) },
        '127.0.0.1', environmentPort);
    const cloudPort = await freePort();
    await checkListener('explicit external host and dynamic port', [],
        { OSFLOW_HOST: '0.0.0.0', PORT: String(cloudPort) }, '0.0.0.0', cloudPort);
    const cliPort = await freePort();
    await checkListener('CLI port overrides environment', ['--port', String(cliPort)], { PORT: 'invalid' },
        '127.0.0.1', cliPort);
    console.log('Startup verification passed for 11 cases.');
}

verify().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
