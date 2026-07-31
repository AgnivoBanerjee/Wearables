/* GENERATED FILE — do not hand-edit. Source: ../../../proto/control.proto.
 * Regenerate from sdk/ with:
 *   node_modules/.bin/pbjs -t static-module -w esm -o src/adapters/control.pb.js ../proto/control.proto
 * (protobufjs-cli is a devDependency purely for this regen step — the
 * generated output only needs the much smaller `protobufjs` runtime,
 * already a real dependency.) See protocol.js's header comment for why
 * Control Point specifically moved to protobuf, and
 * docs/15_BLE_SDK_Deep_Dive.html for the full writeup. */
/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-mixed-operators, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars, default-case, jsdoc/require-param*/
import $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;
const $Object = $util.global.Object, $undefined = $util.global.undefined, $Error = $util.global.Error, $TypeError = $util.global.TypeError, $Number = $util.global.Number, $isFinite = $util.global.isFinite, $String = $util.global.String, $Boolean = $util.global.Boolean;

// Exported root namespace
const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const wearable = $root.wearable = (() => {

    /**
     * Namespace wearable.
     * @exports wearable
     * @namespace
     */
    const wearable = {};

    wearable.control = (function() {

        /**
         * Namespace control.
         * @memberof wearable
         * @namespace
         */
        const control = {};

        /**
         * ActivityMode enum.
         * @name wearable.control.ActivityMode
         * @enum {number}
         * @property {number} REST=0 REST value
         * @property {number} WORKOUT=1 WORKOUT value
         * @property {number} SLEEP=2 SLEEP value
         */
        control.ActivityMode = (function() {
            const valuesById = $Object.create(null), values = $Object.create(valuesById);
            values[valuesById[0] = "REST"] = 0;
            values[valuesById[1] = "WORKOUT"] = 1;
            values[valuesById[2] = "SLEEP"] = 2;
            return values;
        })();

        control.SetPlaybackSpeed = (function() {

            /**
             * Properties of a SetPlaybackSpeed.
             * @typedef {Object} wearable.control.SetPlaybackSpeed.$Properties
             * @property {number|null} [multiplier] SetPlaybackSpeed multiplier
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of a SetPlaybackSpeed.
             * @memberof wearable.control
             * @interface ISetPlaybackSpeed
             * @augments wearable.control.SetPlaybackSpeed.$Properties
             * @deprecated Use wearable.control.SetPlaybackSpeed.$Properties instead.
             */

            /**
             * Shape of a SetPlaybackSpeed.
             * @typedef {wearable.control.SetPlaybackSpeed.$Properties} wearable.control.SetPlaybackSpeed.$Shape
             */

            /**
             * Constructs a new SetPlaybackSpeed.
             * @memberof wearable.control
             * @classdesc Represents a SetPlaybackSpeed.
             * @constructor
             * @param {wearable.control.SetPlaybackSpeed.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const SetPlaybackSpeed = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * SetPlaybackSpeed multiplier.
             * @member {number} multiplier
             * @memberof wearable.control.SetPlaybackSpeed
             * @instance
             */
            SetPlaybackSpeed.prototype.multiplier = 0;

            /**
             * Creates a new SetPlaybackSpeed instance using the specified properties.
             * @function create
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {wearable.control.SetPlaybackSpeed.$Properties=} [properties] Properties to set
             * @returns {wearable.control.SetPlaybackSpeed} SetPlaybackSpeed instance
             * @type {{
             *   (properties: wearable.control.SetPlaybackSpeed.$Shape): wearable.control.SetPlaybackSpeed & wearable.control.SetPlaybackSpeed.$Shape;
             *   (properties?: wearable.control.SetPlaybackSpeed.$Properties): wearable.control.SetPlaybackSpeed;
             * }}
             */
            SetPlaybackSpeed.create = function(properties) {
                return new SetPlaybackSpeed(properties);
            };

            /**
             * Encodes the specified SetPlaybackSpeed message. Does not implicitly {@link wearable.control.SetPlaybackSpeed.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {wearable.control.SetPlaybackSpeed.$Properties} message SetPlaybackSpeed message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SetPlaybackSpeed.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.multiplier != null && $Object.hasOwnProperty.call(message, "multiplier") && !$Object.is(message.multiplier, 0))
                    writer.uint32(/* id 1, wireType 5 =*/13).float(message.multiplier);
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified SetPlaybackSpeed message, length delimited. Does not implicitly {@link wearable.control.SetPlaybackSpeed.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {wearable.control.SetPlaybackSpeed.$Properties} message SetPlaybackSpeed message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SetPlaybackSpeed.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes a SetPlaybackSpeed message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.SetPlaybackSpeed & wearable.control.SetPlaybackSpeed.$Shape} SetPlaybackSpeed
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SetPlaybackSpeed.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.SetPlaybackSpeed(), value;
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    let wireType = tag & 7;
                    switch (tag >>>= 3) {
                    case 1: {
                            if (wireType !== 5)
                                break;
                            if (!$Object.is(value = reader.float(), 0))
                                message.multiplier = value;
                            else
                                delete message.multiplier;
                            continue;
                        }
                    }
                    reader.skipType(wireType, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes a SetPlaybackSpeed message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.SetPlaybackSpeed & wearable.control.SetPlaybackSpeed.$Shape} SetPlaybackSpeed
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SetPlaybackSpeed.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies a SetPlaybackSpeed message.
             * @function verify
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            SetPlaybackSpeed.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                if (message.multiplier != null && $Object.hasOwnProperty.call(message, "multiplier"))
                    if (typeof message.multiplier !== "number")
                        return "multiplier: number expected";
                return null;
            };

            /**
             * Creates a SetPlaybackSpeed message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.SetPlaybackSpeed} SetPlaybackSpeed
             */
            SetPlaybackSpeed.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.SetPlaybackSpeed)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.SetPlaybackSpeed: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let message = new $root.wearable.control.SetPlaybackSpeed();
                if (object.multiplier != null)
                    if (!$Object.is($Number(object.multiplier), 0))
                        message.multiplier = $Number(object.multiplier);
                return message;
            };

            /**
             * Creates a plain object from a SetPlaybackSpeed message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {wearable.control.SetPlaybackSpeed} message SetPlaybackSpeed
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            SetPlaybackSpeed.toObject = function (message, options, _depth) {
                if (!options)
                    options = {};
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let object = {};
                if (options.defaults)
                    object.multiplier = 0;
                if (message.multiplier != null && $Object.hasOwnProperty.call(message, "multiplier"))
                    object.multiplier = options.json && !$isFinite(message.multiplier) ? $String(message.multiplier) : message.multiplier;
                return object;
            };

            /**
             * Converts this SetPlaybackSpeed to JSON.
             * @function toJSON
             * @memberof wearable.control.SetPlaybackSpeed
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            SetPlaybackSpeed.prototype.toJSON = function() {
                return SetPlaybackSpeed.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for SetPlaybackSpeed
             * @function getTypeUrl
             * @memberof wearable.control.SetPlaybackSpeed
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            SetPlaybackSpeed.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.SetPlaybackSpeed";
            };

            return SetPlaybackSpeed;
        })();

        control.RequestSync = (function() {

            /**
             * Properties of a RequestSync.
             * @typedef {Object} wearable.control.RequestSync.$Properties
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of a RequestSync.
             * @memberof wearable.control
             * @interface IRequestSync
             * @augments wearable.control.RequestSync.$Properties
             * @deprecated Use wearable.control.RequestSync.$Properties instead.
             */

            /**
             * Shape of a RequestSync.
             * @typedef {wearable.control.RequestSync.$Properties} wearable.control.RequestSync.$Shape
             */

            /**
             * Constructs a new RequestSync.
             * @memberof wearable.control
             * @classdesc Represents a RequestSync.
             * @constructor
             * @param {wearable.control.RequestSync.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const RequestSync = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * Creates a new RequestSync instance using the specified properties.
             * @function create
             * @memberof wearable.control.RequestSync
             * @static
             * @param {wearable.control.RequestSync.$Properties=} [properties] Properties to set
             * @returns {wearable.control.RequestSync} RequestSync instance
             * @type {{
             *   (properties: wearable.control.RequestSync.$Shape): wearable.control.RequestSync & wearable.control.RequestSync.$Shape;
             *   (properties?: wearable.control.RequestSync.$Properties): wearable.control.RequestSync;
             * }}
             */
            RequestSync.create = function(properties) {
                return new RequestSync(properties);
            };

            /**
             * Encodes the specified RequestSync message. Does not implicitly {@link wearable.control.RequestSync.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.RequestSync
             * @static
             * @param {wearable.control.RequestSync.$Properties} message RequestSync message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            RequestSync.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified RequestSync message, length delimited. Does not implicitly {@link wearable.control.RequestSync.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.RequestSync
             * @static
             * @param {wearable.control.RequestSync.$Properties} message RequestSync message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            RequestSync.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes a RequestSync message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.RequestSync
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.RequestSync & wearable.control.RequestSync.$Shape} RequestSync
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            RequestSync.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.RequestSync();
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    reader.skipType(tag & 7, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes a RequestSync message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.RequestSync
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.RequestSync & wearable.control.RequestSync.$Shape} RequestSync
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            RequestSync.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies a RequestSync message.
             * @function verify
             * @memberof wearable.control.RequestSync
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            RequestSync.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                return null;
            };

            /**
             * Creates a RequestSync message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.RequestSync
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.RequestSync} RequestSync
             */
            RequestSync.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.RequestSync)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.RequestSync: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                return new $root.wearable.control.RequestSync();
            };

            /**
             * Creates a plain object from a RequestSync message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.RequestSync
             * @static
             * @param {wearable.control.RequestSync} message RequestSync
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            RequestSync.toObject = function () {
                return {};
            };

            /**
             * Converts this RequestSync to JSON.
             * @function toJSON
             * @memberof wearable.control.RequestSync
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            RequestSync.prototype.toJSON = function() {
                return RequestSync.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for RequestSync
             * @function getTypeUrl
             * @memberof wearable.control.RequestSync
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            RequestSync.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.RequestSync";
            };

            return RequestSync;
        })();

        control.OtaStub = (function() {

            /**
             * Properties of an OtaStub.
             * @typedef {Object} wearable.control.OtaStub.$Properties
             * @property {string|null} [version] OtaStub version
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of an OtaStub.
             * @memberof wearable.control
             * @interface IOtaStub
             * @augments wearable.control.OtaStub.$Properties
             * @deprecated Use wearable.control.OtaStub.$Properties instead.
             */

            /**
             * Shape of an OtaStub.
             * @typedef {wearable.control.OtaStub.$Properties} wearable.control.OtaStub.$Shape
             */

            /**
             * Constructs a new OtaStub.
             * @memberof wearable.control
             * @classdesc Represents an OtaStub.
             * @constructor
             * @param {wearable.control.OtaStub.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const OtaStub = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * OtaStub version.
             * @member {string} version
             * @memberof wearable.control.OtaStub
             * @instance
             */
            OtaStub.prototype.version = "";

            /**
             * Creates a new OtaStub instance using the specified properties.
             * @function create
             * @memberof wearable.control.OtaStub
             * @static
             * @param {wearable.control.OtaStub.$Properties=} [properties] Properties to set
             * @returns {wearable.control.OtaStub} OtaStub instance
             * @type {{
             *   (properties: wearable.control.OtaStub.$Shape): wearable.control.OtaStub & wearable.control.OtaStub.$Shape;
             *   (properties?: wearable.control.OtaStub.$Properties): wearable.control.OtaStub;
             * }}
             */
            OtaStub.create = function(properties) {
                return new OtaStub(properties);
            };

            /**
             * Encodes the specified OtaStub message. Does not implicitly {@link wearable.control.OtaStub.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.OtaStub
             * @static
             * @param {wearable.control.OtaStub.$Properties} message OtaStub message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            OtaStub.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.version != null && $Object.hasOwnProperty.call(message, "version") && message.version !== "")
                    writer.uint32(/* id 1, wireType 2 =*/10).string(message.version);
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified OtaStub message, length delimited. Does not implicitly {@link wearable.control.OtaStub.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.OtaStub
             * @static
             * @param {wearable.control.OtaStub.$Properties} message OtaStub message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            OtaStub.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes an OtaStub message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.OtaStub
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.OtaStub & wearable.control.OtaStub.$Shape} OtaStub
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            OtaStub.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.OtaStub(), value;
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    let wireType = tag & 7;
                    switch (tag >>>= 3) {
                    case 1: {
                            if (wireType !== 2)
                                break;
                            if ((value = reader.stringVerify()).length)
                                message.version = value;
                            else
                                delete message.version;
                            continue;
                        }
                    }
                    reader.skipType(wireType, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes an OtaStub message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.OtaStub
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.OtaStub & wearable.control.OtaStub.$Shape} OtaStub
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            OtaStub.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies an OtaStub message.
             * @function verify
             * @memberof wearable.control.OtaStub
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            OtaStub.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                    if (!$util.isString(message.version))
                        return "version: string expected";
                return null;
            };

            /**
             * Creates an OtaStub message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.OtaStub
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.OtaStub} OtaStub
             */
            OtaStub.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.OtaStub)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.OtaStub: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let message = new $root.wearable.control.OtaStub();
                if (object.version != null)
                    if (typeof object.version !== "string" || object.version.length)
                        message.version = $String(object.version);
                return message;
            };

            /**
             * Creates a plain object from an OtaStub message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.OtaStub
             * @static
             * @param {wearable.control.OtaStub} message OtaStub
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            OtaStub.toObject = function (message, options, _depth) {
                if (!options)
                    options = {};
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let object = {};
                if (options.defaults)
                    object.version = "";
                if (message.version != null && $Object.hasOwnProperty.call(message, "version"))
                    object.version = message.version;
                return object;
            };

            /**
             * Converts this OtaStub to JSON.
             * @function toJSON
             * @memberof wearable.control.OtaStub
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            OtaStub.prototype.toJSON = function() {
                return OtaStub.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for OtaStub
             * @function getTypeUrl
             * @memberof wearable.control.OtaStub
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            OtaStub.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.OtaStub";
            };

            return OtaStub;
        })();

        control.SetActivityMode = (function() {

            /**
             * Properties of a SetActivityMode.
             * @typedef {Object} wearable.control.SetActivityMode.$Properties
             * @property {wearable.control.ActivityMode|null} [mode] SetActivityMode mode
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of a SetActivityMode.
             * @memberof wearable.control
             * @interface ISetActivityMode
             * @augments wearable.control.SetActivityMode.$Properties
             * @deprecated Use wearable.control.SetActivityMode.$Properties instead.
             */

            /**
             * Shape of a SetActivityMode.
             * @typedef {wearable.control.SetActivityMode.$Properties} wearable.control.SetActivityMode.$Shape
             */

            /**
             * Constructs a new SetActivityMode.
             * @memberof wearable.control
             * @classdesc Represents a SetActivityMode.
             * @constructor
             * @param {wearable.control.SetActivityMode.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const SetActivityMode = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * SetActivityMode mode.
             * @member {wearable.control.ActivityMode} mode
             * @memberof wearable.control.SetActivityMode
             * @instance
             */
            SetActivityMode.prototype.mode = 0;

            /**
             * Creates a new SetActivityMode instance using the specified properties.
             * @function create
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {wearable.control.SetActivityMode.$Properties=} [properties] Properties to set
             * @returns {wearable.control.SetActivityMode} SetActivityMode instance
             * @type {{
             *   (properties: wearable.control.SetActivityMode.$Shape): wearable.control.SetActivityMode & wearable.control.SetActivityMode.$Shape;
             *   (properties?: wearable.control.SetActivityMode.$Properties): wearable.control.SetActivityMode;
             * }}
             */
            SetActivityMode.create = function(properties) {
                return new SetActivityMode(properties);
            };

            /**
             * Encodes the specified SetActivityMode message. Does not implicitly {@link wearable.control.SetActivityMode.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {wearable.control.SetActivityMode.$Properties} message SetActivityMode message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SetActivityMode.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.mode != null && $Object.hasOwnProperty.call(message, "mode") && message.mode !== 0)
                    writer.uint32(/* id 1, wireType 0 =*/8).int32(message.mode);
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified SetActivityMode message, length delimited. Does not implicitly {@link wearable.control.SetActivityMode.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {wearable.control.SetActivityMode.$Properties} message SetActivityMode message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            SetActivityMode.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes a SetActivityMode message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.SetActivityMode & wearable.control.SetActivityMode.$Shape} SetActivityMode
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SetActivityMode.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.SetActivityMode(), value;
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    let wireType = tag & 7;
                    switch (tag >>>= 3) {
                    case 1: {
                            if (wireType !== 0)
                                break;
                            if (value = reader.int32())
                                message.mode = value;
                            else
                                delete message.mode;
                            continue;
                        }
                    }
                    reader.skipType(wireType, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes a SetActivityMode message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.SetActivityMode & wearable.control.SetActivityMode.$Shape} SetActivityMode
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            SetActivityMode.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies a SetActivityMode message.
             * @function verify
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            SetActivityMode.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                if (message.mode != null && $Object.hasOwnProperty.call(message, "mode"))
                    if (typeof message.mode !== "number" || (message.mode | 0) !== message.mode)
                        return "mode: enum value expected";
                return null;
            };

            /**
             * Creates a SetActivityMode message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.SetActivityMode} SetActivityMode
             */
            SetActivityMode.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.SetActivityMode)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.SetActivityMode: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let message = new $root.wearable.control.SetActivityMode();
                if (object.mode !== 0 && (typeof object.mode !== "string" || $root.wearable.control.ActivityMode[object.mode] !== 0))
                    switch (object.mode) {
                    case "REST":
                    case 0:
                        message.mode = 0;
                        break;
                    case "WORKOUT":
                    case 1:
                        message.mode = 1;
                        break;
                    case "SLEEP":
                    case 2:
                        message.mode = 2;
                        break;
                    default:
                        if (typeof object.mode === "number" && (object.mode | 0) === object.mode)
                            message.mode = object.mode;
                    }
                return message;
            };

            /**
             * Creates a plain object from a SetActivityMode message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {wearable.control.SetActivityMode} message SetActivityMode
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            SetActivityMode.toObject = function (message, options, _depth) {
                if (!options)
                    options = {};
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let object = {};
                if (options.defaults)
                    object.mode = options.enums === $String ? "REST" : 0;
                if (message.mode != null && $Object.hasOwnProperty.call(message, "mode"))
                    object.mode = options.enums === $String ? $root.wearable.control.ActivityMode[message.mode] === $undefined ? message.mode : $root.wearable.control.ActivityMode[message.mode] : message.mode;
                return object;
            };

            /**
             * Converts this SetActivityMode to JSON.
             * @function toJSON
             * @memberof wearable.control.SetActivityMode
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            SetActivityMode.prototype.toJSON = function() {
                return SetActivityMode.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for SetActivityMode
             * @function getTypeUrl
             * @memberof wearable.control.SetActivityMode
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            SetActivityMode.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.SetActivityMode";
            };

            return SetActivityMode;
        })();

        control.ControlCommand = (function() {

            /**
             * Properties of a ControlCommand.
             * @typedef {Object} wearable.control.ControlCommand.$Properties
             * @property {wearable.control.SetPlaybackSpeed.$Properties|null} [setPlaybackSpeed] ControlCommand setPlaybackSpeed
             * @property {wearable.control.RequestSync.$Properties|null} [requestSync] ControlCommand requestSync
             * @property {wearable.control.OtaStub.$Properties|null} [otaStub] ControlCommand otaStub
             * @property {wearable.control.SetActivityMode.$Properties|null} [setActivityMode] ControlCommand setActivityMode
             * @property {"setPlaybackSpeed"|"requestSync"|"otaStub"|"setActivityMode"} [command] ControlCommand command
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of a ControlCommand.
             * @memberof wearable.control
             * @interface IControlCommand
             * @augments wearable.control.ControlCommand.$Properties
             * @deprecated Use wearable.control.ControlCommand.$Properties instead.
             */

            /**
             * Narrowed shape of a ControlCommand.
             * @typedef {{
             *   setPlaybackSpeed?: wearable.control.SetPlaybackSpeed.$Shape|null;
             *   requestSync?: wearable.control.RequestSync.$Shape|null;
             *   otaStub?: wearable.control.OtaStub.$Shape|null;
             *   setActivityMode?: wearable.control.SetActivityMode.$Shape|null;
             *   $unknowns?: Array.<Uint8Array>;
             * } & (
             *   ({ command?: undefined; setPlaybackSpeed?: null; requestSync?: null; otaStub?: null; setActivityMode?: null }|{ command?: "setPlaybackSpeed"; setPlaybackSpeed: wearable.control.SetPlaybackSpeed.$Shape; requestSync?: null; otaStub?: null; setActivityMode?: null }|{ command?: "requestSync"; setPlaybackSpeed?: null; requestSync: wearable.control.RequestSync.$Shape; otaStub?: null; setActivityMode?: null }|{ command?: "otaStub"; setPlaybackSpeed?: null; requestSync?: null; otaStub: wearable.control.OtaStub.$Shape; setActivityMode?: null }|{ command?: "setActivityMode"; setPlaybackSpeed?: null; requestSync?: null; otaStub?: null; setActivityMode: wearable.control.SetActivityMode.$Shape })
             * )} wearable.control.ControlCommand.$Shape
             */

            /**
             * Constructs a new ControlCommand.
             * @memberof wearable.control
             * @classdesc Represents a ControlCommand.
             * @constructor
             * @param {wearable.control.ControlCommand.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const ControlCommand = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * ControlCommand setPlaybackSpeed.
             * @member {wearable.control.SetPlaybackSpeed.$Properties|null|undefined} setPlaybackSpeed
             * @memberof wearable.control.ControlCommand
             * @instance
             */
            ControlCommand.prototype.setPlaybackSpeed = null;

            /**
             * ControlCommand requestSync.
             * @member {wearable.control.RequestSync.$Properties|null|undefined} requestSync
             * @memberof wearable.control.ControlCommand
             * @instance
             */
            ControlCommand.prototype.requestSync = null;

            /**
             * ControlCommand otaStub.
             * @member {wearable.control.OtaStub.$Properties|null|undefined} otaStub
             * @memberof wearable.control.ControlCommand
             * @instance
             */
            ControlCommand.prototype.otaStub = null;

            /**
             * ControlCommand setActivityMode.
             * @member {wearable.control.SetActivityMode.$Properties|null|undefined} setActivityMode
             * @memberof wearable.control.ControlCommand
             * @instance
             */
            ControlCommand.prototype.setActivityMode = null;

            // OneOf field names bound to virtual getters and setters
            let $oneOfFields;

            /**
             * ControlCommand command.
             * @member {"setPlaybackSpeed"|"requestSync"|"otaStub"|"setActivityMode"|undefined} command
             * @memberof wearable.control.ControlCommand
             * @instance
             */
            $Object.defineProperty(ControlCommand.prototype, "command", {
                get: $util.oneOfGetter($oneOfFields = ["setPlaybackSpeed", "requestSync", "otaStub", "setActivityMode"]),
                set: $util.oneOfSetter($oneOfFields)
            });

            /**
             * Creates a new ControlCommand instance using the specified properties.
             * @function create
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {wearable.control.ControlCommand.$Properties=} [properties] Properties to set
             * @returns {wearable.control.ControlCommand} ControlCommand instance
             * @type {{
             *   (properties: wearable.control.ControlCommand.$Shape): wearable.control.ControlCommand & wearable.control.ControlCommand.$Shape;
             *   (properties?: wearable.control.ControlCommand.$Properties): wearable.control.ControlCommand;
             * }}
             */
            ControlCommand.create = function(properties) {
                return new ControlCommand(properties);
            };

            /**
             * Encodes the specified ControlCommand message. Does not implicitly {@link wearable.control.ControlCommand.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {wearable.control.ControlCommand.$Properties} message ControlCommand message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            ControlCommand.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.setPlaybackSpeed != null && $Object.hasOwnProperty.call(message, "setPlaybackSpeed"))
                    $root.wearable.control.SetPlaybackSpeed.encode(message.setPlaybackSpeed, writer.uint32(/* id 1, wireType 2 =*/10).fork(), _depth + 1).ldelim();
                if (message.requestSync != null && $Object.hasOwnProperty.call(message, "requestSync"))
                    $root.wearable.control.RequestSync.encode(message.requestSync, writer.uint32(/* id 2, wireType 2 =*/18).fork(), _depth + 1).ldelim();
                if (message.otaStub != null && $Object.hasOwnProperty.call(message, "otaStub"))
                    $root.wearable.control.OtaStub.encode(message.otaStub, writer.uint32(/* id 3, wireType 2 =*/26).fork(), _depth + 1).ldelim();
                if (message.setActivityMode != null && $Object.hasOwnProperty.call(message, "setActivityMode"))
                    $root.wearable.control.SetActivityMode.encode(message.setActivityMode, writer.uint32(/* id 4, wireType 2 =*/34).fork(), _depth + 1).ldelim();
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified ControlCommand message, length delimited. Does not implicitly {@link wearable.control.ControlCommand.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {wearable.control.ControlCommand.$Properties} message ControlCommand message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            ControlCommand.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes a ControlCommand message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.ControlCommand & wearable.control.ControlCommand.$Shape} ControlCommand
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            ControlCommand.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.ControlCommand();
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    let wireType = tag & 7;
                    switch (tag >>>= 3) {
                    case 1: {
                            if (wireType !== 2)
                                break;
                            message.setPlaybackSpeed = $root.wearable.control.SetPlaybackSpeed.decode(reader, reader.uint32(), $undefined, _depth + 1, message.setPlaybackSpeed);
                            message.command = "setPlaybackSpeed";
                            continue;
                        }
                    case 2: {
                            if (wireType !== 2)
                                break;
                            message.requestSync = $root.wearable.control.RequestSync.decode(reader, reader.uint32(), $undefined, _depth + 1, message.requestSync);
                            message.command = "requestSync";
                            continue;
                        }
                    case 3: {
                            if (wireType !== 2)
                                break;
                            message.otaStub = $root.wearable.control.OtaStub.decode(reader, reader.uint32(), $undefined, _depth + 1, message.otaStub);
                            message.command = "otaStub";
                            continue;
                        }
                    case 4: {
                            if (wireType !== 2)
                                break;
                            message.setActivityMode = $root.wearable.control.SetActivityMode.decode(reader, reader.uint32(), $undefined, _depth + 1, message.setActivityMode);
                            message.command = "setActivityMode";
                            continue;
                        }
                    }
                    reader.skipType(wireType, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes a ControlCommand message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.ControlCommand & wearable.control.ControlCommand.$Shape} ControlCommand
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            ControlCommand.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies a ControlCommand message.
             * @function verify
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            ControlCommand.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                let properties = {};
                if (message.setPlaybackSpeed != null && $Object.hasOwnProperty.call(message, "setPlaybackSpeed")) {
                    properties.command = 1;
                    {
                        let error = $root.wearable.control.SetPlaybackSpeed.verify(message.setPlaybackSpeed, _depth + 1);
                        if (error)
                            return "setPlaybackSpeed." + error;
                    }
                }
                if (message.requestSync != null && $Object.hasOwnProperty.call(message, "requestSync")) {
                    if (properties.command === 1)
                        return "command: multiple values";
                    properties.command = 1;
                    {
                        let error = $root.wearable.control.RequestSync.verify(message.requestSync, _depth + 1);
                        if (error)
                            return "requestSync." + error;
                    }
                }
                if (message.otaStub != null && $Object.hasOwnProperty.call(message, "otaStub")) {
                    if (properties.command === 1)
                        return "command: multiple values";
                    properties.command = 1;
                    {
                        let error = $root.wearable.control.OtaStub.verify(message.otaStub, _depth + 1);
                        if (error)
                            return "otaStub." + error;
                    }
                }
                if (message.setActivityMode != null && $Object.hasOwnProperty.call(message, "setActivityMode")) {
                    if (properties.command === 1)
                        return "command: multiple values";
                    properties.command = 1;
                    {
                        let error = $root.wearable.control.SetActivityMode.verify(message.setActivityMode, _depth + 1);
                        if (error)
                            return "setActivityMode." + error;
                    }
                }
                return null;
            };

            /**
             * Creates a ControlCommand message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.ControlCommand} ControlCommand
             */
            ControlCommand.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.ControlCommand)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.ControlCommand: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let message = new $root.wearable.control.ControlCommand();
                if (object.setPlaybackSpeed != null) {
                    if (!$util.isObject(object.setPlaybackSpeed))
                        throw $TypeError(".wearable.control.ControlCommand.setPlaybackSpeed: object expected");
                    message.setPlaybackSpeed = $root.wearable.control.SetPlaybackSpeed.fromObject(object.setPlaybackSpeed, _depth + 1);
                }
                if (object.requestSync != null) {
                    if (!$util.isObject(object.requestSync))
                        throw $TypeError(".wearable.control.ControlCommand.requestSync: object expected");
                    message.requestSync = $root.wearable.control.RequestSync.fromObject(object.requestSync, _depth + 1);
                }
                if (object.otaStub != null) {
                    if (!$util.isObject(object.otaStub))
                        throw $TypeError(".wearable.control.ControlCommand.otaStub: object expected");
                    message.otaStub = $root.wearable.control.OtaStub.fromObject(object.otaStub, _depth + 1);
                }
                if (object.setActivityMode != null) {
                    if (!$util.isObject(object.setActivityMode))
                        throw $TypeError(".wearable.control.ControlCommand.setActivityMode: object expected");
                    message.setActivityMode = $root.wearable.control.SetActivityMode.fromObject(object.setActivityMode, _depth + 1);
                }
                return message;
            };

            /**
             * Creates a plain object from a ControlCommand message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {wearable.control.ControlCommand} message ControlCommand
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            ControlCommand.toObject = function (message, options, _depth) {
                if (!options)
                    options = {};
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let object = {};
                if (message.setPlaybackSpeed != null && $Object.hasOwnProperty.call(message, "setPlaybackSpeed")) {
                    object.setPlaybackSpeed = $root.wearable.control.SetPlaybackSpeed.toObject(message.setPlaybackSpeed, options, _depth + 1);
                    if (options.oneofs)
                        object.command = "setPlaybackSpeed";
                }
                if (message.requestSync != null && $Object.hasOwnProperty.call(message, "requestSync")) {
                    object.requestSync = $root.wearable.control.RequestSync.toObject(message.requestSync, options, _depth + 1);
                    if (options.oneofs)
                        object.command = "requestSync";
                }
                if (message.otaStub != null && $Object.hasOwnProperty.call(message, "otaStub")) {
                    object.otaStub = $root.wearable.control.OtaStub.toObject(message.otaStub, options, _depth + 1);
                    if (options.oneofs)
                        object.command = "otaStub";
                }
                if (message.setActivityMode != null && $Object.hasOwnProperty.call(message, "setActivityMode")) {
                    object.setActivityMode = $root.wearable.control.SetActivityMode.toObject(message.setActivityMode, options, _depth + 1);
                    if (options.oneofs)
                        object.command = "setActivityMode";
                }
                return object;
            };

            /**
             * Converts this ControlCommand to JSON.
             * @function toJSON
             * @memberof wearable.control.ControlCommand
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            ControlCommand.prototype.toJSON = function() {
                return ControlCommand.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for ControlCommand
             * @function getTypeUrl
             * @memberof wearable.control.ControlCommand
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            ControlCommand.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.ControlCommand";
            };

            return ControlCommand;
        })();

        control.ControlResponse = (function() {

            /**
             * Properties of a ControlResponse.
             * @typedef {Object} wearable.control.ControlResponse.$Properties
             * @property {number|null} [opcode] ControlResponse opcode
             * @property {boolean|null} [success] ControlResponse success
             * @property {string|null} [message] ControlResponse message
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */

            /**
             * Properties of a ControlResponse.
             * @memberof wearable.control
             * @interface IControlResponse
             * @augments wearable.control.ControlResponse.$Properties
             * @deprecated Use wearable.control.ControlResponse.$Properties instead.
             */

            /**
             * Shape of a ControlResponse.
             * @typedef {wearable.control.ControlResponse.$Properties} wearable.control.ControlResponse.$Shape
             */

            /**
             * Constructs a new ControlResponse.
             * @memberof wearable.control
             * @classdesc Represents a ControlResponse.
             * @constructor
             * @param {wearable.control.ControlResponse.$Properties=} [properties] Properties to set
             * @property {Array.<Uint8Array>} [$unknowns] Unknown fields preserved while decoding when enabled
             */
            const ControlResponse = function (properties) {
                if (properties)
                    for (let keys = $Object.keys(properties), i = 0; i < keys.length; ++i)
                        if (properties[keys[i]] != null && keys[i] !== "__proto__")
                            this[keys[i]] = properties[keys[i]];
            };

            /**
             * ControlResponse opcode.
             * @member {number} opcode
             * @memberof wearable.control.ControlResponse
             * @instance
             */
            ControlResponse.prototype.opcode = 0;

            /**
             * ControlResponse success.
             * @member {boolean} success
             * @memberof wearable.control.ControlResponse
             * @instance
             */
            ControlResponse.prototype.success = false;

            /**
             * ControlResponse message.
             * @member {string} message
             * @memberof wearable.control.ControlResponse
             * @instance
             */
            ControlResponse.prototype.message = "";

            /**
             * Creates a new ControlResponse instance using the specified properties.
             * @function create
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {wearable.control.ControlResponse.$Properties=} [properties] Properties to set
             * @returns {wearable.control.ControlResponse} ControlResponse instance
             * @type {{
             *   (properties: wearable.control.ControlResponse.$Shape): wearable.control.ControlResponse & wearable.control.ControlResponse.$Shape;
             *   (properties?: wearable.control.ControlResponse.$Properties): wearable.control.ControlResponse;
             * }}
             */
            ControlResponse.create = function(properties) {
                return new ControlResponse(properties);
            };

            /**
             * Encodes the specified ControlResponse message. Does not implicitly {@link wearable.control.ControlResponse.verify|verify} messages.
             * @function encode
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {wearable.control.ControlResponse.$Properties} message ControlResponse message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            ControlResponse.encode = function (message, writer, _depth) {
                if (!writer)
                    writer = $Writer.create();
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                if (message.opcode != null && $Object.hasOwnProperty.call(message, "opcode") && message.opcode !== 0)
                    writer.uint32(/* id 1, wireType 0 =*/8).uint32(message.opcode);
                if (message.success != null && $Object.hasOwnProperty.call(message, "success") && message.success !== false)
                    writer.uint32(/* id 2, wireType 0 =*/16).bool(message.success);
                if (message.message != null && $Object.hasOwnProperty.call(message, "message") && message.message !== "")
                    writer.uint32(/* id 3, wireType 2 =*/26).string(message.message);
                if (message.$unknowns != null && $Object.hasOwnProperty.call(message, "$unknowns"))
                    for (let i = 0; i < message.$unknowns.length; ++i)
                        writer.raw(message.$unknowns[i]);
                return writer;
            };

            /**
             * Encodes the specified ControlResponse message, length delimited. Does not implicitly {@link wearable.control.ControlResponse.verify|verify} messages.
             * @function encodeDelimited
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {wearable.control.ControlResponse.$Properties} message ControlResponse message or plain object to encode
             * @param {$protobuf.Writer} [writer] Writer to encode to
             * @returns {$protobuf.Writer} Writer
             */
            ControlResponse.encodeDelimited = function(message, writer) {
                return this.encode(message, (writer || $Writer.create()).fork()).ldelim();
            };

            /**
             * Decodes a ControlResponse message from the specified reader or buffer.
             * @function decode
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @param {number} [length] Message length if known beforehand
             * @returns {wearable.control.ControlResponse & wearable.control.ControlResponse.$Shape} ControlResponse
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            ControlResponse.decode = function (reader, length, _end, _depth, _target) {
                if (!(reader instanceof $Reader))
                    reader = $Reader.create(reader);
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $Reader.recursionLimit)
                    throw $Error("max depth exceeded");
                let end = length === $undefined ? reader.len : reader.pos + length, message = _target || new $root.wearable.control.ControlResponse(), value;
                while (reader.pos < end) {
                    let start = reader.pos;
                    let tag = reader.tag();
                    if (tag === _end) {
                        _end = $undefined;
                        break;
                    }
                    let wireType = tag & 7;
                    switch (tag >>>= 3) {
                    case 1: {
                            if (wireType !== 0)
                                break;
                            if (value = reader.uint32())
                                message.opcode = value;
                            else
                                delete message.opcode;
                            continue;
                        }
                    case 2: {
                            if (wireType !== 0)
                                break;
                            if (value = reader.bool())
                                message.success = value;
                            else
                                delete message.success;
                            continue;
                        }
                    case 3: {
                            if (wireType !== 2)
                                break;
                            if ((value = reader.stringVerify()).length)
                                message.message = value;
                            else
                                delete message.message;
                            continue;
                        }
                    }
                    reader.skipType(wireType, _depth, tag);
                    if (!reader.discardUnknown) {
                        $util.makeProp(message, "$unknowns", false);
                        (message.$unknowns || (message.$unknowns = [])).push(reader.raw(start, reader.pos));
                    }
                }
                if (_end !== $undefined)
                    throw $Error("missing end group");
                return message;
            };

            /**
             * Decodes a ControlResponse message from the specified reader or buffer, length delimited.
             * @function decodeDelimited
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
             * @returns {wearable.control.ControlResponse & wearable.control.ControlResponse.$Shape} ControlResponse
             * @throws {Error} If the payload is not a reader or valid buffer
             * @throws {$protobuf.util.ProtocolError} If required fields are missing
             */
            ControlResponse.decodeDelimited = function(reader) {
                if (!(reader instanceof $Reader))
                    reader = new $Reader(reader);
                return this.decode(reader, reader.uint32());
            };

            /**
             * Verifies a ControlResponse message.
             * @function verify
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {Object.<string,*>} message Plain object to verify
             * @returns {string|null} `null` if valid, otherwise the reason why it is not
             */
            ControlResponse.verify = function (message, _depth) {
                if (typeof message !== "object" || message === null)
                    return "object expected";
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    return "max depth exceeded";
                if (message.opcode != null && $Object.hasOwnProperty.call(message, "opcode"))
                    if (!$util.isInteger(message.opcode))
                        return "opcode: integer expected";
                if (message.success != null && $Object.hasOwnProperty.call(message, "success"))
                    if (typeof message.success !== "boolean")
                        return "success: boolean expected";
                if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                    if (!$util.isString(message.message))
                        return "message: string expected";
                return null;
            };

            /**
             * Creates a ControlResponse message from a plain object. Also converts values to their respective internal types.
             * @function fromObject
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {Object.<string,*>} object Plain object
             * @returns {wearable.control.ControlResponse} ControlResponse
             */
            ControlResponse.fromObject = function (object, _depth) {
                if (object instanceof $root.wearable.control.ControlResponse)
                    return object;
                if (!$util.isObject(object))
                    throw $TypeError(".wearable.control.ControlResponse: object expected");
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let message = new $root.wearable.control.ControlResponse();
                if (object.opcode != null)
                    if ($Number(object.opcode) !== 0)
                        message.opcode = object.opcode >>> 0;
                if (object.success != null)
                    if (object.success)
                        message.success = $Boolean(object.success);
                if (object.message != null)
                    if (typeof object.message !== "string" || object.message.length)
                        message.message = $String(object.message);
                return message;
            };

            /**
             * Creates a plain object from a ControlResponse message. Also converts values to other types if specified.
             * @function toObject
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {wearable.control.ControlResponse} message ControlResponse
             * @param {$protobuf.IConversionOptions} [options] Conversion options
             * @returns {Object.<string,*>} Plain object
             */
            ControlResponse.toObject = function (message, options, _depth) {
                if (!options)
                    options = {};
                if (_depth === $undefined)
                    _depth = 0;
                if (_depth > $util.recursionLimit)
                    throw $Error("max depth exceeded");
                let object = {};
                if (options.defaults) {
                    object.opcode = 0;
                    object.success = false;
                    object.message = "";
                }
                if (message.opcode != null && $Object.hasOwnProperty.call(message, "opcode"))
                    object.opcode = message.opcode;
                if (message.success != null && $Object.hasOwnProperty.call(message, "success"))
                    object.success = message.success;
                if (message.message != null && $Object.hasOwnProperty.call(message, "message"))
                    object.message = message.message;
                return object;
            };

            /**
             * Converts this ControlResponse to JSON.
             * @function toJSON
             * @memberof wearable.control.ControlResponse
             * @instance
             * @returns {Object.<string,*>} JSON object
             */
            ControlResponse.prototype.toJSON = function() {
                return ControlResponse.toObject(this, $protobuf.util.toJSONOptions);
            };

            /**
             * Gets the type url for ControlResponse
             * @function getTypeUrl
             * @memberof wearable.control.ControlResponse
             * @static
             * @param {string} [prefix] Custom type url prefix, defaults to `"type.googleapis.com"`
             * @returns {string} The type url
             */
            ControlResponse.getTypeUrl = function(prefix) {
                if (prefix === $undefined)
                    prefix = "type.googleapis.com";
                return prefix + "/wearable.control.ControlResponse";
            };

            return ControlResponse;
        })();

        return control;
    })();

    return wearable;
})();

export {
  $root as default
};
