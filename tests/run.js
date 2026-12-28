// Runs every test-*.js file here and reports each one.

const fs = require("node:fs");
const path = require("node:path");

let failed = 0;

fs.readdirSync(__dirname)
    .filter(file => /^test-.*\.js$/.test(file))
    .forEach(file => {

        try {

            require(path.join(__dirname, file));

            console.log(`ok      ${file}`);

        } catch (error) {

            failed++;

            console.log(`FAILED  ${file}\n${error.message}\n${error.stack}`);

        }

    });

process.exitCode = failed ? 1 : 0;
