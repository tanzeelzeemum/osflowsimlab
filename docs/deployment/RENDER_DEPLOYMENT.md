# Deploy OSFlow SimLab on Render Free

OSFlow SimLab is an **Interactive Operating Systems Simulation Laboratory**. One Docker-backed Render Web Service serves the dashboard and the existing C++17 simulation API. Render terminates public HTTPS and forwards HTTP to the container. Site visitors use the assigned `https://<service>.onrender.com` URL without a port. [Render Web Services](https://render.com/docs/web-services) · [Docker on Render](https://render.com/docs/docker)

## 1. Review the files and publish to GitHub

Open PowerShell. Use the [exact publication file list](PUBLICATION_FILES.txt) to stage the source, tests, vendored dependencies and their licenses, and deployment files. The Task 14 evidence stays local under `docs/evidence`. Git ignores that folder, local build output, editor state, common secret files, and temporary staging.

```powershell
Set-Location 'D:\OS Project'
if (-not (Test-Path -LiteralPath '.git')) { git init -b main }
git --literal-pathspecs add --pathspec-from-file=docs/deployment/PUBLICATION_FILES.txt
$expected = Get-Content -LiteralPath '.\docs\deployment\PUBLICATION_FILES.txt'
$staged = git diff --cached --name-only
$difference = Compare-Object ($expected | Sort-Object) ($staged | Sort-Object)
if ($difference) { $difference; throw 'Staged files differ from the publication list.' }
git status --short --branch
git diff --cached --stat
git check-ignore -- docs/evidence/README.md
```

1. Review the staged file list and diff. Then sign in to GitHub and create an **empty repository** named `osflowsimlab`. You can keep the repository **Private** while the Render website is public. Leave the initial README, license, and .gitignore options unchecked. [GitHub guide for existing local code](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
2. Set a Git author identity you are comfortable including in commit metadata if Git prompts. You can use your GitHub no-reply email. Commit the reviewed files, connect the empty repository, and push. Replace `YOUR-GITHUB-NAME` with your account or organization name. Complete authentication in Git Credential Manager or your browser if prompted. [GitHub commit email](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)

```powershell
git commit -m "Prepare OSFlow SimLab for Render"
git remote -v
git remote add origin https://github.com/YOUR-GITHUB-NAME/osflowsimlab.git
git push -u origin main
```

If an `origin` already appears, verify that it points to the intended GitHub repository and skip `git remote add`. After the push, confirm the branch and files in GitHub. The repository you connect to Render can remain private.

## 2. Create one Free Web Service

1. In the Render Dashboard, choose **New → Web Service**, connect GitHub, and select the repository. Install or authorize Render's GitHub integration for this repository if prompted. [Render Git provider setup](https://render.com/docs/git-provider)
2. Set the service name to `osflowsimlab`, the branch to `main`, the language/runtime to **Docker**, and the compute plan to **Free**. Use the repository root and Dockerfile path `./Dockerfile`. Leave **Docker Command** blank to use the image entrypoint.
3. Under **Advanced**, use `/api/health` as the HTTP health check. Disable automatic deploys if you want to review changes before each rollout. Keep the service on **Free**. [Health checks](https://render.com/docs/health-checks) · [Free plan](https://render.com/docs/free)
4. Select **Deploy Web Service**. Open the service's deploy or events view and read the build and startup logs. Render builds the multi-stage Dockerfile. The runtime launches the server as a non-root user with `OSFLOW_HOST=0.0.0.0`. It reads Render's `PORT` from the environment. The required settings are in the image and the platform environment, so leave the environment variables form empty.
5. Copy the assigned HTTPS URL from the service page after the deploy is Live. The preferred URL is `https://osflowsimlab.onrender.com`. Render assigns a unique subdomain. If the preferred name is unavailable, try `osflow-simulation-lab` and use the actual assigned URL.

The root [render.yaml](../../render.yaml) is an optional Blueprint for the same single Free Docker service with manual redeploys. Choose **New → Blueprint** and connect the repository if you prefer that route. Review the resource preview for one Free Web Service before applying. Use one creation route to avoid duplicate services. [Blueprint reference](https://render.com/docs/blueprint-spec)

## 3. Verify the public deployment

Replace the address below with the one displayed by Render. The first request after idle can take about a minute. After the homepage loads, check the health endpoint and run a representative API request.

```powershell
$site = 'https://YOUR-ASSIGNED-SERVICE.onrender.com'
Start-Process "$site/"
Invoke-RestMethod "$site/api/health"
Invoke-RestMethod "$site/api/paging/run" -Method Post -ContentType 'application/json' -Body '{"algorithm":"fifo","frame_count":2,"references":[1,2,1,3,1]}'
```

Expect the health result `status: ok` and a paging summary of **4 faults and 1 hit**. In the browser, confirm the OSFlow SimLab heading and online indicator. Load a preset, run and step through each simulator, and use **Compare all** in CPU, Memory, and Paging. In DevTools **Network**, confirm the requests use the same HTTPS origin as the page.

## Local Windows and optional Docker verification

On Windows, starting the executable without options and with `OSFLOW_HOST` and `PORT` unset binds to `127.0.0.1:8080`. The `PORT` environment variable changes the port. The existing `--port` option takes precedence. The host setting accepts `127.0.0.1` and `0.0.0.0`. Use the external address setting only for the container or an explicit integration check. [Windows build and dashboard guide](../../DASHBOARD.md) · [API contract](../../API.md)

From the project root, after building with the documented Windows commands and stopping the local server, check startup behavior with Node.js 22 or later. This test uses port 8080 and temporary ports that it releases on exit.

```powershell
$env:Path = 'C:\Program Files\CodeBlocks\MinGW\bin;' + $env:Path
node .\tests\server_startup.cjs .\build\dashboard\osflow_server.exe
```

If a Docker engine in Linux-container mode is available, build the runtime image and map the test port to loopback. Keep the first terminal open and use Ctrl+C when finished.

```powershell
Set-Location 'D:\OS Project'
docker build --pull -t osflow-simlab .
docker run --rm --name osflow-simlab-local -e PORT=18081 -p 127.0.0.1:18080:18081 osflow-simlab
```

In another PowerShell window:

```powershell
Set-Location 'D:\OS Project'
Invoke-RestMethod 'http://127.0.0.1:18080/api/health'
node .\tests\dashboard_smoke.cjs http://127.0.0.1:18080
node .\tests\comparison_smoke.cjs http://127.0.0.1:18080
```

## Troubleshoot and redeploy

| Symptom | Check |
|---|---|
| Build fails | Start with the first error in the deploy log. Verify the Dockerfile is at the repository root and that `include`, `src`, `frontend`, `third_party`, and `CMakeLists.txt` are in the pushed branch. Docker needs access to its base image and Debian packages on a cold build. |
| Port scan or health check fails | Check the startup log for `0.0.0.0` and the assigned `PORT`. Check that the Docker Command field is blank and the health path is `/api/health`. |
| The first visit shows a waiting page | A Free service sleeps after 15 minutes without inbound traffic. A new request wakes it, typically in about a minute. |
| GitHub repo is missing from Render | Check that the Render integration has access to the specific repository and the correct GitHub account or organization. |
| Dashboard shows unavailable | Open `/api/health` on the same HTTPS origin and check deploy logs. Use the service URL displayed in the dashboard. |

When changing code, build and test locally, check the staged diff, push the intended commit, and choose **Manual Deploy → Deploy latest commit** for a service with auto-deploy disabled. Verify the deployed commit and repeat the health and browser checks. Free resources share workspace usage limits, including monthly instance hours, outbound bandwidth, and build usage. Workspace billing settings affect how usage beyond included allowances is handled. Review those settings and keep paid compute and add-ons disabled unless you intend to use them. [Deploys](https://render.com/docs/deploys) · [Troubleshooting](https://render.com/docs/troubleshooting-deploys) · [Free tier limits](https://render.com/docs/free)

## Public workload limits

The API keeps its 1 MiB request-body limit, JSON nesting limit, and bounded workload sizes. The limits include 1,000 scheduling processes and 50,000 Round Robin slices, 128 memory partitions and 512 requests, and 128 paging frames with up to 5,000 references or 250,000 trace slots. Dashboard routes serve an explicit allowlist, and the browser path uses same-origin requests.

The simulation endpoints are public and have no application-level account system or per-client rate limit. Repeated large valid workloads or concurrent comparisons can exhaust CPU, memory, workers, or bandwidth on a Free instance. Check the service metrics and logs during demonstrations. If public traffic becomes sustained, evaluate an edge rate limit or restricted access before widening usage. [API validation and limits](../../API.md)
