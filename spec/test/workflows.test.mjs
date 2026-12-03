import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtemp, readdir, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

const read = (name) => readFile(new URL(`../../.github/workflows/${name}`, import.meta.url), "utf8");
const workflows = async () => (await readdir(new URL("../../.github/workflows/", import.meta.url))).filter((name) => name.endsWith(".yml")).sort();

// Every action the workflows use, pinned to the commit its release tag named when it was looked up with git ls-remote:
// a tag that moves changes nothing here. Each of these releases runs on Node 24. To update one, look up the new tag's
// commit and change it here and in every workflow at once.
const ACTIONS = {
    "actions/checkout": "3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1",
    "actions/create-github-app-token": "bcd2ba49218906704ab6c1aa796996da409d3eb1 # v3.2.0",
    "actions/download-artifact": "3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c # v8.0.1",
    "actions/setup-node": "820762786026740c76f36085b0efc47a31fe5020 # v7.0.0",
    "actions/upload-artifact": "043fb46d1a93c77aae656e7c1c64a875d1fc6a0a # v7.0.1",
    "astral-sh/setup-uv": "c18668ad3cf93ea998bef934396af7bb5c839dc7 # v10.2.0",
    "denoland/setup-deno": "22d081ff2d3a40755e97629de92e3bcbfa7cf2ed # v2.0.5",
    "googleapis/release-please-action": "45996ed1f6d02564a971a2fa1b5860e934307cf7 # v5.0.0",
    "oven-sh/setup-bun": "0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0",
    "pypa/gh-action-pypi-publish": "dc37677b2e1c63e2034f94d8a5b11f265b73ba33 # v1.14.2",
    "shivammathur/setup-php": "f3e473d116dcccaddc5834248c87452386958240 # v2, at 2.37.2",
};

/** One job of a workflow: its lines from its name to the next job's. */
function jobText(workflow, job) {
    const start = workflow.indexOf(`\n  ${job}:\n`);
    assert.ok(start >= 0, `the job ${job}`);
    const next = workflow.slice(start + 1).search(/\n {2}[\w-]+:\n/);
    return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("CI checks the contract on every pull request and every push to main", async () => {
    const ci = await read("ci.yml");
    assert.match(ci, /pull_request:/);
    assert.match(ci, /branches: \[main\]/);
    assert.match(ci, /working-directory: spec/);
    for (const command of ["npm ci", "npm test", "npm run validate"]) assert.match(ci, new RegExp(`run: ${command}\\n`), command);
});

test("every action a workflow uses is pinned to a commit, with the release it was as a comment", async () => {
    for (const name of await workflows()) {
        const text = await read(name);
        const uses = [...text.matchAll(/uses: ([\w.-]+\/[\w.-]+)@(.+)\n/g)];
        assert.equal(uses.length, text.match(/uses:/g)?.length ?? 0, `${name}: every uses: names an action and a ref`);
        for (const [, action, ref] of uses) assert.equal(ref, ACTIONS[action], `${name}: ${action}`);
    }
});

test("every job runs on Ubuntu 24.04, whatever ubuntu-latest moves to", async () => {
    for (const name of await workflows()) {
        const text = await read(name);
        assert.match(text, /runs-on: ubuntu-24\.04\n/, name);
        assert.doesNotMatch(text, /runs-on: (?!ubuntu-24\.04\n)/, name);
    }
});

test("the JavaScript SDK's checks run on Node 20, 22 and 24 when js/ or spec/ changes", async () => {
    const js = await read("js.yml");
    assert.match(js, /pull_request:\n\s+paths:\n\s+- "js\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/js\.yml"\n/);
    assert.match(js, /push:\n\s+branches: \[main\]\n\s+paths:\n\s+- "js\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/js\.yml"\n/);
    assert.match(js, /node: \[20, 22, 24\]/);
    assert.match(js, /node-version: \$\{\{ matrix\.node \}\}/);
    assert.match(js, /working-directory: js\n/);
    assert.match(js, /cache-dependency-path: js\/package-lock\.json/);
    const steps = ["npm ci", "npm run lint", "npm run typecheck", "npm test", "npm run build"].map((command) => js.indexOf(`run: ${command}\n`));
    assert.ok(steps.every((index) => index > 0), "every step is there");
    assert.deepEqual([...steps].sort((a, b) => a - b), steps, "in this order");
});

test("the agents packages' checks run on Node 20, 22 and 24 when agents/ or spec/agents/ changes, generated files included", async () => {
    const agents = await read("agents.yml");
    assert.match(agents, /pull_request:\n\s+paths:\n\s+- "agents\/\*\*"\n\s+- "spec\/agents\/\*\*"\n\s+- "\.github\/workflows\/agents\.yml"\n/);
    assert.match(agents, /push:\n\s+branches: \[main\]\n\s+paths:\n\s+- "agents\/\*\*"\n\s+- "spec\/agents\/\*\*"\n\s+- "\.github\/workflows\/agents\.yml"\n/);
    assert.match(agents, /node: \[20, 22, 24\]/);
    assert.match(agents, /node-version: \$\{\{ matrix\.node \}\}/);
    assert.match(agents, /working-directory: agents\n/);
    assert.match(agents, /cache-dependency-path: agents\/package-lock\.json/);
    // The protocol's types and the worklet module are generated and committed: CI fails when they are stale.
    // Each package reads the one before it through its built types, so the build comes before lint.
    const steps = ["npm ci", "npm run generate", "git diff --exit-code", "npm run build", "npm run lint", "npm run typecheck", "npm test"]
        .map((command) => agents.indexOf(`run: ${command}\n`));
    assert.ok(steps.every((index) => index > 0), "every step is there");
    assert.deepEqual([...steps].sort((a, b) => a - b), steps, "in this order");
});

test("the JavaScript SDK's built package runs mocked calls on Node, Bun and Deno", async () => {
    const js = await read("js.yml");
    assert.match(js, /run: npm run build\n\s+- run: node smoke\/runtimes\.mjs\n/);
    assert.match(js, /uses: oven-sh\/setup-bun@/);
    assert.match(js, /run: bun smoke\/runtimes\.mjs\n/);
    assert.match(js, /uses: denoland\/setup-deno@/);
    assert.match(js, /run: deno run --no-prompt --allow-read --allow-write --allow-net=127\.0\.0\.1 --allow-env=TMPDIR,TMP,TEMP smoke\/runtimes\.mjs\n/);
});

test("the Python SDK's checks run on Python 3.10 to 3.14 when python/ or spec/ changes", async () => {
    const python = await read("python.yml");
    assert.match(python, /pull_request:\n\s+paths:\n\s+- "python\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/python\.yml"\n/);
    assert.match(python, /push:\n\s+branches: \[main\]\n\s+paths:\n\s+- "python\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/python\.yml"\n/);
    assert.match(python, /python: \["3\.10", "3\.11", "3\.12", "3\.13", "3\.14"\]/);
    assert.match(python, /python-version: \$\{\{ matrix\.python \}\}/);
    assert.match(python, /working-directory: python\n/);
    // A test that hangs instead of failing must not hold a runner for GitHub's six hours.
    assert.match(python, /runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    const steps = ["uv sync --locked", "uv run ruff check", "uv run ruff format --check", "uv run pyright", "uv run mypy", "uv run pytest", "uv build"].map((command) => python.indexOf(`run: ${command}\n`));
    assert.ok(steps.every((index) => index > 0), "every step is there");
    assert.deepEqual([...steps].sort((a, b) => a - b), steps, "in this order");
});

test("the Python SDK's tests also run on the oldest httpx and pydantic its pyproject.toml allows", async () => {
    const python = await read("python.yml");
    assert.match(python, /name: Python 3\.10 on the lowest dependencies\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(python, /python-version: "3\.10"\n\s+# pyproject\.toml's floors/);
    // Quoted, since ": " would end a plain YAML value.
    assert.match(python, /run: uv venv\n\s+- run: 'uv pip install --only-binary=:all: --resolution lowest-direct -e \. "pytest==9\.1\.1" "pytest-asyncio==1\.4\.0"'\n\s+- run: \.venv\/bin\/python -m pytest -q\n/);
});

test("the PHP SDK's checks run on PHP 8.2 to 8.5 when php/ or spec/ changes", async () => {
    const php = await read("php.yml");
    assert.match(php, /pull_request:\n\s+paths:\n\s+- "php\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/php\.yml"\n/);
    assert.match(php, /push:\n\s+branches: \[main\]\n\s+paths:\n\s+- "php\/\*\*"\n\s+- "spec\/\*\*"\n\s+- "\.github\/workflows\/php\.yml"\n/);
    assert.match(php, /php: \["8\.2", "8\.3", "8\.4", "8\.5"\]/);
    assert.match(php, /php-version: \$\{\{ matrix\.php \}\}\n\s+coverage: none\n/);
    assert.match(php, /working-directory: php\n/);
    // A test that hangs instead of failing must not hold a runner for GitHub's six hours.
    assert.match(php, /runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    const steps = ["composer validate --strict", "composer install --no-interaction --no-progress", "vendor/bin/phpstan analyse --no-progress", "vendor/bin/php-cs-fixer check --diff", "vendor/bin/phpunit"].map((command) => php.indexOf(`run: ${command}\n`));
    assert.ok(steps.every((index) => index > 0), "every step is there");
    assert.deepEqual([...steps].sort((a, b) => a - b), steps, "in this order");
});

test("the PHP SDK's checks also run on Guzzle 7, which many apps still use", async () => {
    const php = await read("php.yml");
    assert.match(php, /name: PHP 8\.2 on Guzzle 7\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(php, /run: composer update "guzzlehttp\/guzzle:\^7\.9" --with-all-dependencies --no-interaction --no-progress\n\s+- run: vendor\/bin\/phpunit\n/);
});

test("the PHP SDK's checks also run on Symfony HttpClient 5.4, whose PSR-18 client takes no options", async () => {
    const php = await read("php.yml");
    assert.match(php, /name: PHP 8\.2 on Symfony HttpClient 5\.4\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(php, /run: composer require --dev "symfony\/http-client:\^5\.4" --update-with-all-dependencies --no-interaction --no-progress\n\s+- run: vendor\/bin\/phpunit\n/);
});

test("the PHP SDK's checks also run on the lowest versions its composer.json allows", async () => {
    const php = await read("php.yml");
    assert.match(php, /name: PHP 8\.2 on the lowest dependencies\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(php, /php-version: "8\.2"\n\s+coverage: none\n\s+tools: composer:v2\n\s+# composer\.json's floors/);
    assert.match(php, /run: composer update --prefer-lowest --prefer-stable --no-interaction --no-progress\n\s+- run: vendor\/bin\/phpunit\n/);
});

test("the live smoke tests run nightly and on demand, never on a pull request, with the key from the Actions secret", async () => {
    const smoke = await read("smoke.yml");
    assert.match(smoke, /schedule:\n\s+- cron: /);
    assert.match(smoke, /workflow_dispatch:/);
    assert.doesNotMatch(smoke, /pull_request/);
    assert.match(smoke, /working-directory: js\n/);
    assert.match(smoke, /run: npm run test:smoke\n\s+env:\n\s+NEURONAI_SMOKE_API_KEY: \$\{\{ secrets\.NEURONAI_SMOKE_API_KEY \}\}\n/);
});

test("the Python SDK's smoke tests run on their own, with the key in their step's env alone", async () => {
    const smoke = await read("smoke.yml");
    assert.match(smoke, /name: Python SDK\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(smoke, /working-directory: python\n/);
    assert.match(smoke, /run: uv sync --locked\n/);
    assert.match(smoke, /run: uv run pytest smoke\n\s+env:\n\s+NEURONAI_SMOKE_API_KEY: \$\{\{ secrets\.NEURONAI_SMOKE_API_KEY \}\}\n/);
});

test("the PHP SDK's smoke tests run on their own, apart from its unit tests, with the key in their step's env alone", async () => {
    const smoke = await read("smoke.yml");
    assert.match(smoke, /name: PHP SDK\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 15\n/);
    assert.match(smoke, /working-directory: php\n/);
    assert.match(smoke, /php-version: "8\.5"\n\s+coverage: none\n/);
    assert.match(smoke, /run: composer install --no-interaction --no-progress\n/);
    assert.match(smoke, /run: vendor\/bin\/phpunit --testsuite smoke\n\s+env:\n\s+NEURONAI_SMOKE_API_KEY: \$\{\{ secrets\.NEURONAI_SMOKE_API_KEY \}\}\n/);
});

test("each SDK's smoke suite gets the key in its own step's env, and nothing else sees it", async () => {
    const smoke = await read("smoke.yml");
    // One mention per suite's step: never in a job's or the workflow's env, where every step would see it.
    assert.equal(smoke.match(/secrets\.NEURONAI_SMOKE_API_KEY/g)?.length, 3);
});

test("the PHP SDK's mirror pushes php/, with its history, to naiuz/sdk-php when php/ changes on main", async () => {
    const split = await read("split-php.yml");
    assert.match(split, /on:\n\s+push:\n\s+branches: \[main\]\n\s+paths:\n\s+- "php\/\*\*"\n\s+- "\.github\/workflows\/split-php\.yml"\n\s+workflow_dispatch:\n/);
    assert.doesNotMatch(split, /pull_request/);
    assert.match(split, /permissions:\n\s+contents: read\n/);
    assert.match(split, /concurrency:\n\s+group: split-php\n\s+cancel-in-progress: false\n/);
    // Run by hand from another branch, it would fast-forward the mirror's main to that branch's commits.
    assert.match(split, /mirror:\n\s+name: Mirror php\/ to naiuz\/sdk-php\n\s+if: github\.ref == 'refs\/heads\/main'\n/);
    assert.match(split, /runs-on: ubuntu-24\.04\n\s+timeout-minutes: 10\n/);
    assert.match(split, /uses: actions\/checkout@.+\n\s+if: steps\.key\.outputs\.present == 'true'\n\s+with:\n\s+fetch-depth: 0\n\s+persist-credentials: false\n/);
    assert.match(split, /run: git subtree split --prefix=php --branch=sdk-php\n/);
    // A fast-forward of main alone: never forced, and no tags until the releases add them.
    assert.match(split, /git push git@github\.com:naiuz\/sdk-php\.git sdk-php:refs\/heads\/main\n/);
    assert.doesNotMatch(split, /--force|--tags|--mirror/);
    assert.match(split, /echo "github\.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > ~\/\.ssh\/known_hosts\n/);
    assert.match(split, /StrictHostKeyChecking=yes/);
    // The key only in the two steps that need it.
    assert.equal(split.match(/secrets\.SDK_PHP_DEPLOY_KEY/g)?.length, 2);
    assert.match(split, /env:\n\s+SDK_PHP_DEPLOY_KEY: \$\{\{ secrets\.SDK_PHP_DEPLOY_KEY \}\}\n\s+SDK_PHP_MIRROR: \$\{\{ vars\.SDK_PHP_MIRROR \}\}\n/);
});

test("the PHP SDK's mirror warns without its deploy key, and fails without it once SDK_PHP_MIRROR is on", async () => {
    const split = await read("split-php.yml");
    const script = split.match(/id: key\n[\s\S]*?run: \|\n([\s\S]*?)\n {6}- uses:/)?.[1];
    assert.ok(script, "the key check's script");
    const directory = await mkdtemp(join(tmpdir(), "split-php-"));
    try {
        const check = async (key, mirror) => {
            const output = join(directory, `${key}-${mirror}`);
            const run = spawnSync("bash", ["-e", "-c", script], {env: {PATH: process.env.PATH, GITHUB_OUTPUT: output, SDK_PHP_DEPLOY_KEY: key, SDK_PHP_MIRROR: mirror}, encoding: "utf8"});
            const said = await readFile(output, "utf8").catch(() => "");
            return {status: run.status, stdout: run.stdout, said};
        };
        const missing = await check("", "");
        assert.deepEqual([missing.status, missing.said], [0, "present=false\n"]);
        assert.match(missing.stdout, /^::warning title=Mirror skipped::/);
        const expected = await check("", "on");
        assert.equal(expected.status, 1);
        assert.match(expected.stdout, /^::error title=No deploy key::/);
        const present = await check("-----BEGIN OPENSSH PRIVATE KEY-----", "on");
        assert.deepEqual([present.status, present.said, present.stdout], [0, "present=true\n", ""]);
    } finally {
        await rm(directory, {recursive: true, force: true});
    }
});

test("the release workflow runs on each push to main and by hand, never for a pull request, and one run at a time", async () => {
    const release = await read("release.yml");
    assert.match(release, /^on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n {4}inputs:\n {6}tag:\n/m);
    assert.doesNotMatch(release, /pull_request|workflow_run|schedule:/);
    assert.match(release, /^permissions:\n {2}contents: read\n/m);
    assert.match(release, /^concurrency:\n {2}group: release\n {2}cancel-in-progress: false\n/m);
    // Only naiuz/sdk runs it, not a fork, and no job can hold the concurrency group for GitHub's six hours.
    assert.equal(release.match(/github\.repository == 'naiuz\/sdk'/g)?.length, 9);
    assert.equal(release.match(/timeout-minutes:/g)?.length, release.match(/runs-on:/g)?.length);
});

test("release-please runs on the release app's token, so that CI runs on the release pull requests it opens", async () => {
    const job = jobText(await read("release.yml"), "release-please");
    assert.match(job, /if: github\.event_name == 'push' && github\.repository == 'naiuz\/sdk'\n/);
    assert.match(job, /client-id: \$\{\{ vars\.RELEASE_APP_CLIENT_ID \}\}\n\s+private-key: \$\{\{ secrets\.RELEASE_APP_PRIVATE_KEY \}\}\n\s+permission-contents: write\n\s+permission-issues: write\n\s+permission-pull-requests: write\n/);
    assert.match(job, /token: \$\{\{ steps\.app\.outputs\.token \}\}\n\s+config-file: release-please-config\.json\n\s+manifest-file: \.release-please-manifest\.json\n/);
    // The action names each package's outputs by its path, so the agents packages' carry their folder.
    for (const [output, path] of [
        ["js", "js"], ["python", "python"], ["php", "php"],
        ["agents-protocol", "agents/protocol"], ["agents", "agents/client"], ["agents-vue", "agents/vue"], ["agents-react", "agents/react"], ["agents-widget", "agents/widget"],
    ]) {
        assert.match(job, new RegExp(`${output}: \\$\\{\\{ steps\\.release\\.outputs\\['${path}--tag_name'\\] \\}\\}\\n`));
    }
});

test("each SDK's publish takes only a release-please tag of that SDK on main, once its environment's reviewer approves", async () => {
    const release = await read("release.yml");
    for (const [job, component] of [
        ["npm-build", "js"], ["pypi-build", "python"], ["packagist", "php"],
        ["agents-protocol-npm-build", "agents-protocol"], ["agents-npm-build", "agents"], ["agents-vue-npm-build", "agents-vue"], ["agents-react-npm-build", "agents-react"], ["agents-widget-npm-build", "agents-widget"],
    ]) {
        const text = jobText(release, job);
        assert.match(text, new RegExp(`!cancelled\\(\\) && github\\.repository == 'naiuz/sdk' && github\\.ref == 'refs/heads/main' &&\\n\\s+\\(needs\\.release-please\\.outputs\\.${component} != '' \\|\\| startsWith\\(inputs\\.tag, '${component}-v'\\)\\)\\n`), job);
        assert.match(text, new RegExp(`TAG: \\$\\{\\{ needs\\.release-please\\.outputs\\.${component} \\|\\| inputs\\.tag \\}\\}\\n`), job);
        assert.match(text, /ref: refs\/tags\/\$\{\{ env\.TAG \}\}\n\s+fetch-depth: 0\n\s+persist-credentials: false\n/, job);
        assert.match(text, new RegExp(`id: check\\n\\s+run: node \\.github/scripts/release-check\\.mjs ${component} "\\$TAG"\\n`), job);
    }
    for (const [job, environment] of [
        ["npm", "npm"], ["pypi", "pypi"], ["packagist", "packagist"],
        ["agents-protocol-npm", "npm"], ["agents-npm", "npm"], ["agents-vue-npm", "npm"], ["agents-react-npm", "npm"], ["agents-widget-npm", "npm"],
    ]) {
        assert.match(jobText(release, job), new RegExp(`environment:\\n\\s+name: ${environment}\\n`), job);
    }
});

test("no run script of the release workflow expands an expression, so a tag typed in by hand stays data", async () => {
    const release = await read("release.yml");
    const scripts = [...release.matchAll(/run: (\|\n(?: {10}.*\n|\n)+|.*\n)/g)].map((match) => match[1]);
    assert.ok(scripts.length >= 10);
    for (const script of scripts) assert.doesNotMatch(script, /\$\{\{/, script);
});

test("npm gets @naiuz/sdk once, with provenance, through trusted publishing or the first publish's token", async () => {
    const release = await read("release.yml");
    // Built where no publishing credential is: no install script runs, and no step can mint an OIDC token or read the token.
    const build = jobText(release, "npm-build");
    assert.doesNotMatch(build, /id-token|secrets\./);
    assert.match(build, /outputs:\n\s+version: \$\{\{ steps\.check\.outputs\.version \}\}\n/);
    assert.match(build, /id: check\n[\s\S]*run: npm ci --ignore-scripts\n[\s\S]*run: npm run build\n[\s\S]*run: node smoke\/runtimes\.mjs\n[\s\S]*run: npm pack\n/);
    assert.match(build, /name: npm-package\n\s+path: js\/naiuz-sdk-\*\.tgz\n\s+if-no-files-found: error\n/);
    // Published from that tarball alone, once the npm environment's reviewer approves: no dependency's code runs here.
    const npm = jobText(release, "npm");
    assert.match(npm, /needs: npm-build\n\s+if: \$\{\{ !cancelled\(\) && needs\.npm-build\.result == 'success' \}\}\n/);
    assert.match(npm, /permissions:\n\s+id-token: write\n\s+steps:\n/);
    assert.doesNotMatch(npm, /actions\/checkout|npm ci|npm run|smoke/);
    assert.match(npm, /name: npm-package\n/);
    assert.match(npm, /node-version: 24\n\s+registry-url: https:\/\/registry\.npmjs\.org\n/);
    assert.match(npm, /printf '%s\\n' 11\.5\.1 "\$version" \| sort -V \| head -n 1/);
    assert.match(npm, /NODE_AUTH_TOKEN: \$\{\{ secrets\.NPM_TOKEN \}\}\n\s+VERSION: \$\{\{ needs\.npm-build\.outputs\.version \}\}\n/);
    assert.match(npm, /if \[ "\$\(npm view "@naiuz\/sdk@\$VERSION" version 2>\/dev\/null\)" = "\$VERSION" \]; then\n[\s\S]*else\n\s+npm publish "\.\/naiuz-sdk-\$VERSION\.tgz"\n/);
    // Each npm publish reads the token, and nothing else does.
    assert.equal(release.match(/secrets\.NPM_TOKEN/g)?.length, 6);
});

test("npm gets each agents package once, with provenance, after the package it depends on, and never after it failed", async () => {
    const release = await read("release.yml");
    for (const [component, folder, file, after] of [
        ["agents-protocol", "protocol", "naiuz-agents-protocol", null],
        ["agents", "client", "naiuz-agents", "agents-protocol-npm"],
        ["agents-vue", "vue", "naiuz-agents-vue", "agents-npm"],
        ["agents-react", "react", "naiuz-agents-react", "agents-npm"],
        ["agents-widget", "widget", "naiuz-agents-widget", "agents-npm"],
    ]) {
        const build = jobText(release, `${component}-npm-build`);
        assert.doesNotMatch(build, /id-token|secrets\./, component);
        assert.match(build, /outputs:\n\s+version: \$\{\{ steps\.check\.outputs\.version \}\}\n/, component);
        assert.match(build, /run: npm ci --ignore-scripts\n[\s\S]*run: npm run build\n[\s\S]*run: npm test\n/, component);
        assert.match(build, new RegExp(`run: npm pack\\n\\s+working-directory: agents/${folder}\\n`), component);
        assert.match(build, new RegExp(`name: npm-${component}\\n\\s+path: agents/${folder}/${file}-\\*\\.tgz\\n\\s+if-no-files-found: error\\n`), component);

        const publish = jobText(release, `${component}-npm`);
        const needs = after === null ? `${component}-npm-build` : `\\[${component}-npm-build, ${after}\\]`;
        // A package whose dependency failed to publish waits, since it would name a version npm doesn't have; one
        // that was skipped, with nothing to release, doesn't hold it back.
        const waits = after === null ? "" : ` && needs\\.${after}\\.result != 'failure'`;
        assert.match(publish, new RegExp(`needs: ${needs}\\n\\s+if: \\$\\{\\{ !cancelled\\(\\) && needs\\.${component}-npm-build\\.result == 'success'${waits} \\}\\}\\n`), component);
        assert.match(publish, /permissions:\n\s+id-token: write\n\s+steps:\n/, component);
        assert.doesNotMatch(publish, /actions\/checkout|npm ci|npm run/, component);
        assert.match(publish, new RegExp(`name: npm-${component}\\n`), component);
        assert.match(publish, /printf '%s\\n' 11\.5\.1 "\$version" \| sort -V \| head -n 1/, component);
        assert.match(publish, new RegExp(`if \\[ "\\$\\(npm view "@naiuz/${file.replace("naiuz-", "")}@\\$VERSION" version 2>/dev/null\\)" = "\\$VERSION" \\]; then\\n[\\s\\S]*else\\n\\s+npm publish "\\./${file}-\\$VERSION\\.tgz"\\n`), component);
    }
});

test("PyPI gets naiuz built and checked before the approval, then through trusted publishing from the pypi environment", async () => {
    const release = await read("release.yml");
    const build = jobText(release, "pypi-build");
    assert.match(build, /enable-cache: false\n/);
    assert.match(build, /run: uv build\n[\s\S]*run: uvx twine@7\.0\.0 check --strict dist\/\*\n/);
    assert.match(build, /uv run --isolated --no-project --with "dist\/naiuz-\$VERSION-py3-none-any\.whl" python -c 'import naiuz; print\(naiuz\.__version__\)'/);
    assert.match(build, /name: python-dist\n\s+path: python\/dist\/\n\s+if-no-files-found: error\n/);
    const pypi = jobText(release, "pypi");
    assert.match(pypi, /needs: pypi-build\n\s+if: \$\{\{ !cancelled\(\) && needs\.pypi-build\.result == 'success' \}\}\n/);
    assert.match(pypi, /permissions:\n\s+id-token: write\n\s+steps:\n/);
    assert.match(pypi, /name: python-dist\n\s+path: dist\/\n/);
    assert.match(pypi, /skip-existing: true\n/);
    assert.doesNotMatch(pypi, /password:|PYPI/);
});

test("Packagist gets naiuz/sdk through a tag on the mirror, pushed with its deploy key and never forced", async () => {
    const release = await read("release.yml");
    const packagist = jobText(release, "packagist");
    assert.match(packagist, /echo "github\.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl" > ~\/\.ssh\/known_hosts\n/);
    assert.match(packagist, /StrictHostKeyChecking=yes/);
    assert.match(packagist, /bash \.github\/scripts\/tag-php-mirror\.sh git@github\.com:naiuz\/sdk-php\.git "\$TAG" "v\$VERSION"\n/);
    assert.doesNotMatch(release, /--force|--tags|--mirror/);
    assert.equal(release.match(/secrets\.SDK_PHP_DEPLOY_KEY/g)?.length, 1);
});

test("a weekly run keeps every scheduled workflow enabled, which GitHub turns off after 60 days without activity", async () => {
    const keepalive = await read("keepalive.yml");
    assert.match(keepalive, /schedule:\n\s+- cron: /);
    assert.match(keepalive, /workflow_dispatch:/);
    assert.doesNotMatch(keepalive, /pull_request/);
    assert.match(keepalive, /^permissions:\n {2}contents: read\n/m);
    assert.match(keepalive, /if: github\.repository == 'naiuz\/sdk'\n\s+runs-on: ubuntu-24\.04\n\s+timeout-minutes: 5\n\s+permissions:\n\s+actions: write\n/);
    assert.match(keepalive, /for workflow in drift\.yml smoke\.yml keepalive\.yml; do\n\s+gh api --method PUT "repos\/\$REPOSITORY\/actions\/workflows\/\$workflow\/enable"\n\s+done\n/);
    for (const name of await workflows()) {
        if (/^ {2}schedule:/m.test(await read(name))) assert.ok(keepalive.includes(` ${name}`), `${name} is scheduled, so it is kept enabled`);
    }
});

test("the drift job runs daily and on demand, and only reports drift as drift", async () => {
    const drift = await read("drift.yml");
    assert.match(drift, /schedule:\n\s+- cron: /);
    assert.match(drift, /workflow_dispatch:/);
    assert.match(drift, /issues: write/);
    assert.match(drift, /node scripts\/refresh-spec\.mjs --check/);
    // Exit 1 is drift, which opens or updates the issue; any other failure fails the job instead.
    assert.match(drift, /if \[ "\$code" -ne 0 \] && \[ "\$code" -ne 1 \]; then exit "\$code"; fi/);
    assert.match(drift, /if: steps\.check\.outputs\.code == '1'/);
    assert.match(drift, /--label spec-drift/);
    assert.match(drift, /--jq '\.\[0\]\.number \/\/ empty'/);
});
