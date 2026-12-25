import { MongoMemoryReplSet } from "mongodb-memory-server";

const replicaSet = await MongoMemoryReplSet.create({
    replSet: {
        count: 1,
        storageEngine: "wiredTiger"
    }
});

await replicaSet.stop();
