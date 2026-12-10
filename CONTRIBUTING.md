# Contributing

inkboard is a small, dependency-free Node project. Node 22 or newer is required.

```bash
npm test                         # server and document tests
python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
python3 docs/research/ui-audit.py  # UI audit, needs the app running
```

The app must be running at `http://127.0.0.1:4780` for the UI audit. Start it
with `npm start` in another terminal.

Please keep the paper-and-ink visual language, the German interface copy and
the no-dependency rule. For larger UI changes, include a screenshot and the
audit result in the pull request.
