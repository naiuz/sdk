/** An agent that uses a tool. */
export interface ToolUser {
    /** The agent's id. */
    id: string;
    /** The agent's name. */
    name: string;
    /** Whether its live version uses it. */
    published: boolean;
}

/** A tool agents can use. `config` comes with `retrieve`, `create` and `update`. */
export interface Tool {
    /** The tool's id, `tool_…`. */
    id: string;
    /** `webhook` or `client`, or a kind the platform manages. */
    kind: string;
    /** Its name. */
    name: string;
    /** What it does and when to use it. */
    description: string;
    /** What it calls. */
    target: string | null;
    /** When it was last tested. */
    last_test_at: string | null;
    /** How the last test went. */
    last_test_status: string | null;
    /** The agents that use it. */
    used_by: ToolUser[];
    /** Whether a client tool's result is waited for. */
    wait_for_result: boolean | null;
    /** How long a client tool has, in seconds. */
    timeout_s: number | null;
    /** For `webhook`: `method` and `url`, with `parameters` holding `path`, `query` and `body` lists, each parameter a `name`, a `source` (`model` for what the agent fills in, `fixed`, `variable` or `secret`), and its `type`, `required` and `description`. Also `headers`, `auth`, `response` and `timeout_s`, from 5 to 120. For `client`: `parameters`, a list of `name`, `type`, `required` and `description`, with `wait_for_result` and `timeout_s`, from 1 to 120. A `client` tool can send `{}`. Secrets appear by id. */
    config?: Record<string, unknown>;
}

/** What `updateTool` takes. */
export interface SaveToolRequest {
    /** A `webhook` our servers call, or a `client` tool your page runs. */
    kind: string;
    /** Its name. */
    name: string;
    /** What it does and when to use it. */
    description: string;
    /** For `webhook`: `method` and `url`, with `parameters` holding `path`, `query` and `body` lists, each parameter a `name`, a `source` (`model` for what the agent fills in, `fixed`, `variable` or `secret`), and its `type`, `required` and `description`. Also `headers`, `auth`, `response` and `timeout_s`, from 5 to 120. For `client`: `parameters`, a list of `name`, `type`, `required` and `description`, with `wait_for_result` and `timeout_s`, from 1 to 120. A `client` tool can send `{}`. */
    config: Record<string, unknown>;
    /** The result of a test this config passed. */
    last_test_status?: string | null;
}

/** What `deleteTool` takes. */
export interface DeleteToolParams {
    /** Take it off the agents that use it. Without this, one in use raises a conflict naming them. */
    detach?: boolean | null;
}

/** What `tools.list` takes. */
export interface ListToolsParams {
    /** How many, from 1 to 100 (50 when left out). */
    limit?: number | null;
    /** A page's `next_cursor`, to start from the page after it. */
    cursor?: string | null;
}
