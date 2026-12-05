import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { createWalletConnection } from "../app/orders/wallet-connection.ts";

const first = "0x" + "1".repeat(40);
const second = "0x" + "2".repeat(40);
class Wallet extends EventEmitter {
  calls = [];
  chain = "0x1";
  reject;
  hold;
  async request(options) {
    this.calls.push(options);
    switch (options.method) {
      case "eth_requestAccounts": if (this.reject) throw { code: 4001 }; return this.hold ?? [first];
      case "eth_chainId": return this.chain;
      case "wallet_switchEthereumChain":
        assert.deepEqual(options.params, [{ chainId: "0xa4ec" }]);
        if (this.reject) throw { code: this.reject };
        this.chain = "0xa4ec";
        this.emit("chainChanged", this.chain);
        return null;
      default: assert.fail("Unexpected wallet method");
    }
  }
}
function setup() {
  const wallet = new Wallet();
  let state;
  const connection = createWalletConnection(next => { state = next; });
  return { wallet, connection, get state() { return state; } };
}

test("only explicit connection reads the address and network; switching is separate", async () => {
  const fixture = setup();
  const { wallet, connection } = fixture;
  assert.deepEqual(wallet.calls, []);
  await connection.connect(wallet);
  assert.equal(fixture.state.address, first);
  assert.equal(fixture.state.chain, "0x1");
  assert.deepEqual(wallet.calls.map(call => call.method), ["eth_requestAccounts", "eth_chainId"]);
  await connection.switchToCelo();
  assert.equal(fixture.state.chain, "0xa4ec");
  assert.deepEqual(wallet.calls.map(call => call.method), ["eth_requestAccounts", "eth_chainId", "wallet_switchEthereumChain", "eth_chainId"]);
});

test("missing, rejected and malformed provider responses fail without exposing errors", async () => {
  const fixture = setup();
  await fixture.connection.connect(undefined);
  assert.match(fixture.state.message, /No compatible/);
  fixture.wallet.reject = 4001;
  await fixture.connection.connect(fixture.wallet);
  assert.match(fixture.state.message, /declined/);
  fixture.wallet.reject = undefined;
  fixture.wallet.chain = "invalid";
  await fixture.connection.connect(fixture.wallet);
  assert.equal(fixture.state.address, undefined);
  assert.match(fixture.state.message, /could not connect/i);
});

test("provider account, chain and disconnect events update and clear the view", async () => {
  const fixture = setup();
  await fixture.connection.connect(fixture.wallet);
  fixture.wallet.emit("accountsChanged", [second]);
  fixture.wallet.emit("chainChanged", "0xa4ec");
  assert.equal(fixture.state.address, second);
  assert.equal(fixture.state.chain, "0xa4ec");
  fixture.wallet.emit("disconnect", { code: 4900 });
  assert.equal(fixture.state.address, undefined);
  assert.equal(fixture.wallet.listenerCount("accountsChanged"), 0);
  await fixture.connection.connect(fixture.wallet);
  fixture.wallet.emit("accountsChanged", []);
  assert.equal(fixture.state.address, undefined);
});

test("a declined switch or missing Celo network leaves the existing account connected", async () => {
  const fixture = setup();
  await fixture.connection.connect(fixture.wallet);
  for (const [code, message] of [[4001, /declined/], [4902, /Add Celo/]]) {
    fixture.wallet.reject = code;
    await fixture.connection.switchToCelo();
    assert.match(fixture.state.message, message);
    assert.equal(fixture.state.address, first);
    assert.equal(fixture.state.chain, "0x1");
  }
});

test("disconnect cancels a pending connection and ignores an old provider", async () => {
  const fixture = setup();
  let answer;
  fixture.wallet.hold = new Promise(resolve => { answer = resolve; });
  const pending = fixture.connection.connect(fixture.wallet);
  fixture.connection.disconnect();
  answer([first]);
  await pending;
  fixture.wallet.emit("accountsChanged", [second]);
  assert.equal(fixture.state.address, undefined);
  assert.equal(fixture.wallet.listenerCount("chainChanged"), 0);
});
