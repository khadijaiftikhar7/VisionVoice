// Runs the browser scripts in Node, without a page.
// Run every test with:  node tests/run.js

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

module.exports = function load(...files) {

    const window = {};

    const context = vm.createContext({ window, console, setTimeout });

    files.forEach(file => {

        const location = path.join(__dirname, "..", "static", file);

        vm.runInContext(fs.readFileSync(location, "utf8"), context, {
            filename: file
        });

    });

    return window;

};
