# Changelog

## 0.1.0 (2026-12-04)


### Features

* a page hears when a check stops a reply ([b41eaac](https://github.com/naiuz/sdk/commit/b41eaac07fd1ccd86996f03281bb4e7519b5fe93))
* a page hears when another agent takes the conversation ([86fa191](https://github.com/naiuz/sdk/commit/86fa191ca501335f6011b28f194433edd03145a1))
* a quoted message, an operator's typing, and a reply's stored id in the protocol ([3d2c5f1](https://github.com/naiuz/sdk/commit/3d2c5f10f658d10160e765fc7964b62748dd1f1f))
* a tester's turn says which checks triggered, and why ([731b119](https://github.com/naiuz/sdk/commit/731b119534103d9eebc23cc4ba3e02b35ab1cd73))
* **agents-protocol:** client tools: client_tools, client_tool_call and client_tool_result, and tool calls in turn_debug ([ddd7528](https://github.com/naiuz/sdk/commit/ddd7528492006971bc5a1797aadf015eb027cb75))
* **agents-protocol:** contextual updates, user activity, feedback, tool status and language changes ([ad1540c](https://github.com/naiuz/sdk/commit/ad1540c97b7137b08b5ce624d9e319de8e9b47b1))
* **agents-protocol:** turn_debug says which passages a turn used ([4e5e6d8](https://github.com/naiuz/sdk/commit/4e5e6d85b62b62be5c608f84e259f889e26ee895))
* **agents:** a session starts from an agent's id or a signed link ([784b2e9](https://github.com/naiuz/sdk/commit/784b2e940fa239728df4392f8a73ab023e268956))
* **agents:** the protocol's types, generated from its schema ([be1c938](https://github.com/naiuz/sdk/commit/be1c938a83b2df9b52b175073f7680f35e4fc06a))
* **agents:** turn_debug says why a turn failed; the client reports the conversation's status and survives a callback that throws ([76914be](https://github.com/naiuz/sdk/commit/76914be7b804e5f06824a9de44313658bebb6d61))
* **agents:** what plays under the agent, and a goodbye that finishes ([70302da](https://github.com/naiuz/sdk/commit/70302da685efcc72cdd151a165123e1b7f868057))
* **spec:** history ids, rate_limited, resumable closes and liveness in the agents protocol ([45fa935](https://github.com/naiuz/sdk/commit/45fa9356b21dac5a9d9e9ed1ca6b5348ebaa3259))
* **spec:** the agents protocol's voice events, audio frames and voice close codes ([db0afd1](https://github.com/naiuz/sdk/commit/db0afd16d6f82a74608722f3d6539761ef9f1cc4))
* the Agents Platform in every SDK, and the realtime agents packages ([e3d8aed](https://github.com/naiuz/sdk/commit/e3d8aed8027224f1cb70cde8e438f9931ac94122))
* **widget:** a page hears when operators give the conversation back, and speaks a language its agent does ([d110334](https://github.com/naiuz/sdk/commit/d1103343cd91e47b8fdd61867847d503ae90957d))


### Bug Fixes

* **agents-protocol:** a tool's type is what the engine calls it ([e3221b0](https://github.com/naiuz/sdk/commit/e3221b01e5c3b3059ca0cd1e84187ec27814fb98))
* **agents:** a correction after an interruption is final; playback, text_only and microphone rules stated ([e967ca9](https://github.com/naiuz/sdk/commit/e967ca972f68a54ef0106c7443fcdc0361d0cbad))
