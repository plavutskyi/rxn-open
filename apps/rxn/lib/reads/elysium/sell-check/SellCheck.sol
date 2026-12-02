// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * A sale of a token simulated in one `eth_call`, never deployed. The call puts this code, for that call
 * alone, at three addresses through the RPC's state override: the token's pool (a holder — its balance of the token is
 * the token's own storage, untouched) and two fresh wallets. Run at the pool, it moves the token as a person's round
 * trip would: from the pool to a buyer (a buy), from the buyer to another wallet (a transfer), and from that wallet back
 * into the pool (a sale). Each move is measured by the receiver's balance before and after, so a tax on any of them
 * shows as less arriving than was sent; a move the token refuses stops the run at its stage.
 *
 * What it does not run: the pool's own swap arithmetic (the price is the route's quote) — the pool's code is this one
 * for the call. Nothing here can sign or send: an `eth_call` changes no state.
 */
contract SellCheck {
    receive() external payable {}

    /// Returned first by every run: the answer is this code's, not the pool's own (a node that ignores the override).
    bytes32 public constant MARK = keccak256("rxn.sell-check.v1");

    /// Where the run stopped: 0 the pool holds none, 1 the buy, 2 the transfer, 3 the sale, 4 all three went through.
    function run(address token, address buyer, address next, uint256 amount)
        external
        returns (bytes32 mark, uint8 stage, uint256 sent, uint256 bought, uint256 moved, uint256 sold)
    {
        mark = MARK;
        uint256 held = _balance(token, address(this));
        if (held == 0) return (mark, 0, 0, 0, 0, 0);
        sent = amount == 0 || amount > held / 2 ? held / 2 : amount;
        if (sent == 0) return (mark, 0, 0, 0, 0, 0);

        uint256 before = _balance(token, buyer);
        if (!_transfer(token, buyer, sent)) return (mark, 1, sent, 0, 0, 0);
        bought = _gained(token, buyer, before);
        if (bought == 0) return (mark, 1, sent, 0, 0, 0);

        before = _balance(token, next);
        if (!_pass(buyer, token, next, bought)) return (mark, 2, sent, bought, 0, 0);
        moved = _gained(token, next, before);
        if (moved == 0) return (mark, 2, sent, bought, 0, 0);

        before = _balance(token, address(this));
        if (!_pass(next, token, address(this), moved)) return (mark, 3, sent, bought, moved, 0);
        sold = _gained(token, address(this), before);
        if (sold == 0) return (mark, 3, sent, bought, moved, 0);
        return (mark, 4, sent, bought, moved, sold);
    }

    /// A wallet's own transfer, made by the wallet itself (this code at its address).
    function pass(address token, address to, uint256 amount) external returns (bool) {
        return _transfer(token, to, amount);
    }

    function _pass(address wallet, address token, address to, uint256 amount) private returns (bool) {
        (bool ok, bytes memory data) = wallet.call(abi.encodeWithSelector(this.pass.selector, token, to, amount));
        return ok && data.length >= 32 && abi.decode(data, (bool));
    }

    /// `transfer` as tokens answer it: true, or nothing at all (tokens that return no value).
    function _transfer(address token, address to, uint256 amount) private returns (bool) {
        (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok) return false;
        if (data.length == 0) return token.code.length > 0;
        return data.length >= 32 && abi.decode(data, (bool));
    }

    function _balance(address token, address owner) private view returns (uint256) {
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(0x70a08231, owner));
        return ok && data.length >= 32 ? abi.decode(data, (uint256)) : 0;
    }

    function _gained(address token, address owner, uint256 before) private view returns (uint256) {
        uint256 now_ = _balance(token, owner);
        return now_ > before ? now_ - before : 0;
    }

    /// Calls the pool's own code would answer (a token that asks the pool for its reserves on a sale) get zeros.
    fallback() external payable {
        assembly {
            mstore(0, 0)
            mstore(32, 0)
            mstore(64, 0)
            return(0, 96)
        }
    }
}
