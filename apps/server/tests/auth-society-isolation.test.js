"use strict";

jest.mock("../src/config/supabase", () => ({
    query: jest.fn(),
}));
jest.mock("argon2", () => ({
    __esModule: true,
    default: { verify: jest.fn() },
}));

const database = require("../src/config/supabase");
const argon2 = require("argon2").default;
const { login } = require("../src/shared/auth/auth.service");

describe("society-scoped login", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        process.env.JWT_ACCESS_SECRET = "test-access-secret";
        process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
    });

    test("queries credentials within the selected society", async () => {
        database.query.mockResolvedValue({ rows: [] });

        await expect(login("suresh.kumar", "Demo@1234", "society-two")).rejects.toMatchObject({
            statusCode: 401,
        });

        expect(database.query).toHaveBeenCalledWith(
            expect.stringContaining("AND society_id = $2"),
            ["suresh.kumar", "society-two"],
        );
        expect(argon2.verify).not.toHaveBeenCalled();
    });

    test("rejects a user whose account belongs to another society", async () => {
        database.query.mockResolvedValue({
            rows: [{
                id: "user-one",
                username: "suresh.kumar",
                password_hash: "hash",
                role: "resident",
                society_id: "society-one",
            }],
        });
        argon2.verify.mockResolvedValue(true);

        const result = await login("suresh.kumar", "Demo@1234", "society-one");

        expect(result.user.society_id).toBe("society-one");
        expect(database.query.mock.calls[0][1]).toEqual(["suresh.kumar", "society-one"]);
    });
});
