# Changelog

## 0.1.0 (2026-12-04)


### Features

* **agents-vue:** AgentOrb, the agent's lit sphere, with a still frame and a gradient fallback ([bb5e07d](https://github.com/naiuz/sdk/commit/bb5e07df8328655faf84f658bec40cfdcd0e0c2e))
* **agents-vue:** the Vue package and useConversation ([59410a8](https://github.com/naiuz/sdk/commit/59410a8b51b6604ba42cbae67e5a4c78f6c89ff9))
* **agents:** a session starts from an agent's id or a signed link ([784b2e9](https://github.com/naiuz/sdk/commit/784b2e940fa239728df4392f8a73ab023e268956))
* **agents:** the client tells the agent what's going on, changes devices, and shares its state ([efe03d6](https://github.com/naiuz/sdk/commit/efe03d6ea700c4a511bf06d18fccc3bea4c0f6e7))
* **agents:** turn_debug says why a turn failed; the client reports the conversation's status and survives a callback that throws ([76914be](https://github.com/naiuz/sdk/commit/76914be7b804e5f06824a9de44313658bebb6d61))
* the Agents Platform in every SDK, and the realtime agents packages ([e3d8aed](https://github.com/naiuz/sdk/commit/e3d8aed8027224f1cb70cde8e438f9931ac94122))


### Bug Fixes

* **agents-vue:** endSession() stops a start still on its way ([a577d7f](https://github.com/naiuz/sdk/commit/a577d7f8f5a8788bb7047b40744a7be9b19206ae))
* **agents-vue:** replaced sessions stay quiet and don't delay the next; the orb rests when idle, survives a lost context and keeps its glow ([fde5185](https://github.com/naiuz/sdk/commit/fde5185c9e11f4640c2a2ee131bb27d566e7738d))
* **agents:** what the review of the client found ([923f155](https://github.com/naiuz/sdk/commit/923f1551b9fe7a72d9981a118a66bcf4a9693a43))
