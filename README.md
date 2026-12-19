# Flip evaluator

A tablet web app for sizing up used-car flips: drop in screenshots of a listing and it estimates repair costs (parts plus labor at your rate), the price you'd sell for, a target offer that leaves your profit, risk, and negotiation points.

- Runs in the browser and installs to the Home screen (Chrome menu → Add to Home screen).
- AI: Gemini (free tier), Claude, ChatGPT or Grok, with your own API key. Keys stay in the browser on your device; they are never in this repository.
- Saved cars and settings are stored on the device.

Hosted with GitHub Pages from the `main` branch.

`tools/build.py` turns the Claude-artifact version of the page into this app's `index.html`.
