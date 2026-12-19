"use strict";
require("dotenv/config");
const { pool } = require("../src/config/supabase");

const demoSocieties = [
    { name: "Green Valley Apartments", city: "Hyderabad", state: "Telangana", address: "Plot 42, Hitech City Main Road, Madhapur", pincode: "500081" },
    { name: "Sunrise Residency", city: "Hyderabad", state: "Telangana", address: "Hyderabad, Telangana" },
    { name: "Royal Heights", city: "Hyderabad", state: "Telangana", address: "Hyderabad, Telangana" },
    { name: "Lakeview Apartments", city: "Hyderabad", state: "Telangana", address: "Hyderabad, Telangana" },
    { name: "Green Park Residency", city: "Rajahmundry", state: "Andhra Pradesh", address: "Rajahmundry, Andhra Pradesh" },
    { name: "Sai Enclave", city: "Vijayawada", state: "Andhra Pradesh", address: "Vijayawada, Andhra Pradesh" },
];

async function seedDemoSocieties() {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["onesociety-demo-societies"]);
        await client.query("ALTER TABLE societies ADD COLUMN IF NOT EXISTS state VARCHAR(100)");

        const greenValley = demoSocieties[0];
        const updated = await client.query(
            `UPDATE societies
             SET name = $1::varchar, city = $2::varchar, state = $3::varchar, address = COALESCE(address, $4::text),
                 pincode = COALESCE(pincode, $5::varchar)
             WHERE lower(btrim(name)) = lower($1::varchar)
             RETURNING id`,
            [greenValley.name, greenValley.city, greenValley.state, greenValley.address, greenValley.pincode],
        );
        let inserted = 0;
        if (updated.rowCount === 0) {
            await client.query(
                `INSERT INTO societies (name, city, state, address, pincode)
                 VALUES ($1, $2, $3, $4, $5)`,
                [greenValley.name, greenValley.city, greenValley.state, greenValley.address, greenValley.pincode],
            );
            inserted += 1;
        }

        for (const society of demoSocieties.slice(1)) {
            const result = await client.query(
                `INSERT INTO societies (name, city, state, address)
                 SELECT $1::varchar, $2::varchar, $3::varchar, $4::text
                 WHERE NOT EXISTS (
                   SELECT 1 FROM societies
                   WHERE lower(btrim(name)) = lower($1::varchar)
                     AND lower(btrim(city)) = lower($2::varchar)
                     AND lower(btrim(state)) = lower($3::varchar)
                 )
                 RETURNING id`,
                [society.name, society.city, society.state, society.address],
            );
            inserted += result.rowCount;
        }
        await client.query("COMMIT");
        console.info(`[SUPABASE SEED] Society demo data ready; ${inserted} new records added.`);
    }
    catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
    finally {
        client.release();
        await pool.end();
    }
}

seedDemoSocieties().catch((error) => {
    console.error("[SUPABASE SEED] Could not seed demo societies:", error.message);
    process.exitCode = 1;
});
