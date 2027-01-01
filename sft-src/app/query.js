// DATABASE LOADING


// Keyset pagination. Stop before publishing rows from an earlier session.

async function fetchFinanceRows(
    table,
    userId,
    sortColumn = null,
    ascending = true
) {
    const version = sessionVersion;
    const records = [];
    let cursor = null;

    try {
        while (true) {
            if (
                version !== sessionVersion ||
                currentUser?.id !== userId
            ) {
                return { data: [], error: null };
            }

            let query = db.from(table)
                .select("*")
                .eq("user_id", userId)
                .order("id", { ascending: true })
                .limit(500);

            if (cursor !== null) {
                query = query.gt("id", cursor);
            }

            const { data, error } = await query;

            if (error) throw error;

            if (!Array.isArray(data)) {
                throw new Error("Invalid database response.");
            }

            if (
                version !== sessionVersion ||
                currentUser?.id !== userId
            ) {
                return { data: [], error: null };
            }

            if (data.length === 0) break;
            if (data.some(row => row.user_id !== userId)) {
                throw new Error("Unexpected record owner. Please sign in again.");
            }

            const next = data[data.length - 1].id;

            if (
                (!(typeof next === "string" && next.length) && !Number.isSafeInteger(next)) ||
                (cursor !== null && (typeof next !== typeof cursor || next <= cursor))
            ) {
                throw new Error("Database pagination failed.");
            }

            records.push(...data);
            cursor = next;
        }

        if (sortColumn) {
            records.sort((a, b) => {
                const left = a[sortColumn];
                const right = b[sortColumn];

                if (left === right) return 0;
                if (left == null) return 1;
                if (right == null) return -1;

                const cmp = left < right ? -1 : 1;

                return ascending ? cmp : -cmp;
            });
        }

        return { data: records, error: null };

    } catch (error) {
        return { data: null, error };
    }
}
