#!/usr/bin/env python3
"""Explicit runtime preparation; inspection is offline and never saves model assets."""
import json
import os
import struct
import sys

# Mach-O load commands that name a dylib: LOAD, LOAD_WEAK, REEXPORT, LAZY_LOAD and LOAD_UPWARD.
DYLIB_COMMANDS = {0xC, 0x80000018, 0x8000001F, 0x20, 0x80000023}


def dylib_references(path):
    """Absolute install names one Mach-O image records; reads only its headers and load commands."""
    names = []
    try:
        with open(path, "rb") as image:
            (magic,) = struct.unpack(">I", image.read(4))
            bases = [0]
            if magic in (0xCAFEBABE, 0xCAFEBABF):
                (count,) = struct.unpack(">I", image.read(4))
                entry = ">iiIII" if magic == 0xCAFEBABE else ">iiQQII"
                bases = [struct.unpack(entry, image.read(struct.calcsize(entry)))[2] for _ in range(min(count, 16))]
            for base in bases:
                image.seek(base)
                magic, _, _, _, ncmds, size, _, _ = struct.unpack("<IiiIIIII", image.read(32))
                if magic != 0xFEEDFACF:
                    continue
                commands, at = image.read(size), 0
                for _ in range(ncmds):
                    command, length = struct.unpack_from("<II", commands, at)
                    if command in DYLIB_COMMANDS:
                        (offset,) = struct.unpack_from("<I", commands, at + 8)
                        names.append(os.fsdecode(commands[at + offset:at + length].split(b"\0", 1)[0]))
                    at += length
    except (OSError, struct.error):
        pass
    return [name for name in names if os.path.isabs(name)]


def loaded_objects():
    """Names the ELF loader opened each loaded object by: the search-path name (RUNPATH/RPATH or a system dir,
    usually a soname symlink such as libssl.so.3) or the path given to dlopen, never the realpath /proc/self/maps
    shows. A name the loader built with '..' (an $ORIGIN RUNPATH) is reported as its directory's realpath plus the
    file name, the entry the kernel finds; the confined launcher binds it at that path and at its realpath."""
    import ctypes

    class Info(ctypes.Structure):
        _fields_ = [("addr", ctypes.c_void_p), ("name", ctypes.c_char_p)]

    names = []
    callback = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(Info), ctypes.c_size_t, ctypes.c_void_p)(
        lambda info, size, data: names.append(info.contents.name or b"") or 0)
    ctypes.CDLL(None).dl_iterate_phdr(callback, None)
    paths = set()
    for raw in names:
        name = os.fsdecode(raw)
        # The executable has an empty name and the vDSO a bare one; neither is a file the loader opens.
        if not os.path.isabs(name):
            continue
        paths.add(name if os.path.normpath(name) == name else
                  os.path.join(os.path.realpath(os.path.dirname(name)), os.path.basename(name)))
    return paths


def native_libraries():
    """Loaded images under the paths the loader opens. dyld checks a dependency under the install name its
    referencing image records (often a symlink alias such as /opt/homebrew/opt/openssl@3), not the realpath;
    the ELF loader opens the name it found on its search path (loaded_objects)."""
    if sys.platform.startswith("linux"):
        return sorted(path for path in loaded_objects() if os.path.isfile(path))
    if sys.platform != "darwin":
        return []
    import ctypes
    dyld = ctypes.CDLL(None)
    dyld._dyld_image_count.restype = ctypes.c_uint32
    dyld._dyld_get_image_name.restype = ctypes.c_char_p
    dyld._dyld_get_image_name.argtypes = [ctypes.c_uint32]
    paths = set()
    for index in range(dyld._dyld_image_count()):
        image = os.fsdecode(dyld._dyld_get_image_name(index))
        paths.add(image)
        paths.update(dylib_references(image))
    # Shared-cache system images have no file on disk; the confined profile already grants their trees.
    return sorted(path for path in paths if os.path.isfile(path))


def main():
    request = json.load(sys.stdin)
    install = request.get("install", False)
    for key in ("HF_HUB_OFFLINE", "TRANSFORMERS_OFFLINE"):
        os.environ[key] = "0" if install else "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"
    result = {"prefix": sys.prefix, "base": sys.base_prefix}
    try:
        from sentence_transformers import SentenceTransformer, CrossEncoder
        result["environment"] = {"status": "ok"}
    except Exception as error:
        result["environment"] = {"status": "missing", "detail": str(error)}
        print(json.dumps(result))
        return
    result["models"] = {}
    for kind, spec in request["models"].items():
        cls = SentenceTransformer if kind == "embed" else CrossEncoder
        if install:
            # Only this explicit path may contact the Hub or save model files.
            model = cls(spec["model"], device="cpu", local_files_only=False, trust_remote_code=False)
            model.save_pretrained(spec["path"])
            result["models"][kind] = {"status": "ok"}
            continue
        if not os.path.isdir(spec["path"]):
            result["models"][kind] = {"status": "missing", "detail": spec["path"]}
            continue
        try:
            model = cls(spec["path"], device="cpu", local_files_only=True, trust_remote_code=False)
            result["models"][kind] = {"status": "ok"}
            del model
        except Exception as error:
            result["models"][kind] = {"status": "stale", "detail": str(error)}
    # After imports and model loading, so every library the confined adapters load is already mapped.
    result["libraries"] = native_libraries()
    print(json.dumps(result))


if __name__ == "__main__":
    main()
