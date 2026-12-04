# Changelog

## 0.1.0 (2026-12-04)


### Features

* a page hears when a check stops a reply ([b41eaac](https://github.com/naiuz/sdk/commit/b41eaac07fd1ccd86996f03281bb4e7519b5fe93))
* a page hears when another agent takes the conversation ([86fa191](https://github.com/naiuz/sdk/commit/86fa191ca501335f6011b28f194433edd03145a1))
* a quoted message, an operator's typing, and a reply's stored id in the protocol ([3d2c5f1](https://github.com/naiuz/sdk/commit/3d2c5f10f658d10160e765fc7964b62748dd1f1f))
* a React package: useConversation and the agent orb ([8c197f4](https://github.com/naiuz/sdk/commit/8c197f4b6bdce0c61da770c8ea24726e4dbe9f8d))
* **agents:** a session starts from an agent's id or a signed link ([784b2e9](https://github.com/naiuz/sdk/commit/784b2e940fa239728df4392f8a73ab023e268956))
* **agents:** browser audio: capture and playback worklets, played through a media element ([0698a3d](https://github.com/naiuz/sdk/commit/0698a3d35b0e36966a0a1135eca4b4a99c019a95))
* **agents:** clientTools: the page runs the agent's client tools and answers them ([5099d97](https://github.com/naiuz/sdk/commit/5099d97f6e8e5c400dd1315a9a386dcf61652b88))
* **agents:** durable sends and resuming after a drain or a dropped network ([f79e1c4](https://github.com/naiuz/sdk/commit/f79e1c4ae0ab08b036b2b4c6382cc1b6d5837b72))
* **agents:** the client connects, listens and answers pings ([d2c647e](https://github.com/naiuz/sdk/commit/d2c647e5e9988dfa8cebace043be9307c1ad69c2))
* **agents:** the client tells the agent what's going on, changes devices, and shares its state ([efe03d6](https://github.com/naiuz/sdk/commit/efe03d6ea700c4a511bf06d18fccc3bea4c0f6e7))
* **agents:** turn_debug says why a turn failed; the client reports the conversation's status and survives a callback that throws ([76914be](https://github.com/naiuz/sdk/commit/76914be7b804e5f06824a9de44313658bebb6d61))
* **agents:** voice calls: microphone frames, agent audio, playback reports, mute and volume ([6f00fec](https://github.com/naiuz/sdk/commit/6f00fecfa24431f82117d7412c0d175929a00819))
* **agents:** what plays under the agent, and a goodbye that finishes ([70302da](https://github.com/naiuz/sdk/commit/70302da685efcc72cdd151a165123e1b7f868057))
* the Agents Platform in every SDK, and the realtime agents packages ([e3d8aed](https://github.com/naiuz/sdk/commit/e3d8aed8027224f1cb70cde8e438f9931ac94122))
* **widget:** a page hears when operators give the conversation back, and speaks a language its agent does ([d110334](https://github.com/naiuz/sdk/commit/d1103343cd91e47b8fdd61867847d503ae90957d))
* **widget:** the widget speaks the language its conversation is in ([782e421](https://github.com/naiuz/sdk/commit/782e421bcb88270a94730b74b410107950416ef4))


### Bug Fixes

* a reconnect leaves the language where the conversation has moved it ([5d002cc](https://github.com/naiuz/sdk/commit/5d002cc35565db34b635bdcc91b32962802cad3a))
* **agents:** a client tool call goes to one page, answers nobody waits for are dropped, and a tool name the protocol can't take rejects startSession by name ([b46072c](https://github.com/naiuz/sdk/commit/b46072ce849f81961d8263a7f1ef90451a564079))
* **agents:** a socket that never opens gives up, and a user id is only a label ([76d09ad](https://github.com/naiuz/sdk/commit/76d09adf835d6fa3b5891043459cbdaa5d409e84))
* **agents:** hanging up releases a call's audio at once, and a reply reports each time its audio runs out ([03d17bc](https://github.com/naiuz/sdk/commit/03d17bc4a336ac43388184df5f9880f88664bbaa))
* **agents:** sends always settle, more closes resume, and repeated echoes are dropped ([de965eb](https://github.com/naiuz/sdk/commit/de965eb80b5329da30220f8cece2ef845127635a))
* **agents:** the worklet module is a string built with the package, so an app's bundler can't break it ([21d55c9](https://github.com/naiuz/sdk/commit/21d55c9ab683009d917150c16cc51b4ae42ee060))
* **agents:** what the review of the client found ([923f155](https://github.com/naiuz/sdk/commit/923f1551b9fe7a72d9981a118a66bcf4a9693a43))
* **spec:** a fixture for handback, and no retired unit in the widget's tests ([a92cff8](https://github.com/naiuz/sdk/commit/a92cff8df9c71fcf976b38d4d9bc9ef44f4f6236))
* what the review of the call's ending and its sounds found ([d396a9b](https://github.com/naiuz/sdk/commit/d396a9b9401080eed5cf9b5c3cf7549dd8340b3f))
* **widget:** what the review found ([75cd5be](https://github.com/naiuz/sdk/commit/75cd5bec18656ee974bda4b3206cf7b632333616))
