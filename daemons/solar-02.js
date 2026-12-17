#!/usr/bin/env node
'use strict';
/** SOLAR-02 independent daemon process — TEL-002, SOLAR KERNEL, 127.0.0.1:3102. */
require('../lib/daemon-process').runFromCli('TEL-002');
