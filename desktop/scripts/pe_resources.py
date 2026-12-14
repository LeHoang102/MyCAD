"""Minimal PE (Windows .exe) resource editor: replaces the program icon and the product name strings.

Used by make-portable.py because rcedit (which needs Wine on Linux) is not available on the build machine.
It works without moving anything inside the exe:
  * the new icon images are written into a new section (".mycad") appended at the end of the file, and the existing
    icon resource entries are pointed at them; the icon group is rewritten in place;
  * version strings (FileDescription, ProductName, ...) are overwritten in place, padded with zeros.
Any Authenticode signature is removed (it would no longer be valid anyway).
"""
import struct, sys, io

RT_ICON, RT_GROUP_ICON, RT_VERSION = 3, 14, 16


class PE:
    def __init__(self, data):
        self.d = bytearray(data)
        d = self.d
        self.pe = struct.unpack_from('<I', d, 0x3C)[0]
        assert d[self.pe:self.pe + 4] == b'PE\0\0', 'not a PE file'
        self.coff = self.pe + 4
        self.nsec = struct.unpack_from('<H', d, self.coff + 2)[0]
        self.optsz = struct.unpack_from('<H', d, self.coff + 16)[0]
        self.opt = self.coff + 20
        magic = struct.unpack_from('<H', d, self.opt)[0]
        assert magic == 0x20B, 'only 64-bit (PE32+) supported'
        self.dd = self.opt + 112
        self.sech = self.opt + self.optsz
        self.secalign, self.filealign = struct.unpack_from('<II', d, self.opt + 32)
        self.sections = []
        for i in range(self.nsec):
            o = self.sech + 40 * i
            name = bytes(d[o:o + 8]).rstrip(b'\0').decode('latin1')
            vsize, va, rawsize, rawptr = struct.unpack_from('<IIII', d, o + 8)
            self.sections.append(dict(name=name, vsize=vsize, va=va, rawsize=rawsize, rawptr=rawptr, hdr=o))
        self.rsrc_rva, self.rsrc_size = self.dir(2)

    def dir(self, i):
        return struct.unpack_from('<II', self.d, self.dd + 8 * i)

    def off(self, rva):
        for s in self.sections:
            if s['va'] <= rva < s['va'] + max(s['vsize'], s['rawsize']):
                return rva - s['va'] + s['rawptr']
        raise ValueError('rva %x outside sections' % rva)

    # resource tree: list of (type, id, lang, data_entry_file_offset)
    def leaves(self):
        base = self.off(self.rsrc_rva)
        out = []

        def walk(o, path):
            nn, ni = struct.unpack_from('<HH', self.d, base + o + 12)
            for k in range(nn + ni):
                eo = base + o + 16 + 8 * k
                name, ofs = struct.unpack_from('<II', self.d, eo)
                key = name if not (name & 0x80000000) else ('name', name & 0x7FFFFFFF)
                if ofs & 0x80000000:
                    walk(ofs & 0x7FFFFFFF, path + [key])
                else:
                    out.append((path + [key], base + ofs))
        walk(0, [])
        return out

    def entry(self, deo):
        rva, size, cp, _ = struct.unpack_from('<IIII', self.d, deo)
        return rva, size

    def strip_signature(self):
        rva, size = self.dir(4)  # certificate table: a file offset, not an RVA
        if rva and size:
            if rva + size >= len(self.d) - 8:
                del self.d[rva:]
            struct.pack_into('<II', self.d, self.dd + 8 * 4, 0, 0)
            return True
        return False

    def add_section(self, name, payload):
        d = self.d
        o = self.sech + 40 * self.nsec
        first_raw = min(s['rawptr'] for s in self.sections if s['rawptr'])
        assert o + 40 <= first_raw, 'no room for another section header'
        last = max(self.sections, key=lambda s: s['va'])
        align = lambda v, a: (v + a - 1) // a * a
        va = align(last['va'] + max(last['vsize'], last['rawsize']), self.secalign)
        raw = align(len(d), self.filealign)
        d.extend(b'\0' * (raw - len(d)))
        rawsize = align(len(payload), self.filealign)
        d.extend(payload + b'\0' * (rawsize - len(payload)))
        hdr = name.encode()[:8].ljust(8, b'\0') + struct.pack('<IIIIIIHHI', len(payload), va, rawsize, raw, 0, 0, 0, 0, 0x40000040)
        d[o:o + 40] = hdr
        self.nsec += 1
        struct.pack_into('<H', d, self.coff + 2, self.nsec)
        struct.pack_into('<I', d, self.opt + 56, align(va + len(payload), self.secalign))  # SizeOfImage
        self.sections.append(dict(name=name, vsize=len(payload), va=va, rawsize=rawsize, rawptr=raw, hdr=o))
        return va


def read_ico(path):
    b = open(path, 'rb').read()
    _, typ, n = struct.unpack_from('<HHH', b, 0)
    assert typ == 1
    imgs = []
    for i in range(n):
        w, h, cc, res, planes, bpp, size, ofs = struct.unpack_from('<BBBBHHII', b, 6 + 16 * i)
        imgs.append(dict(w=w, h=h, cc=cc, planes=planes or 1, bpp=bpp or 32, data=b[ofs:ofs + size]))
    return imgs


def set_icon(pe, ico_path):
    imgs = read_ico(ico_path)
    L = pe.leaves()
    icons = {p[1]: deo for p, deo in L if p[0] == RT_ICON}
    groups = [(p, deo) for p, deo in L if p[0] == RT_GROUP_ICON]
    assert groups, 'exe has no icon group'
    gpath, gdeo = groups[0]
    grva, gsize = pe.entry(gdeo)
    goff = pe.off(grva)
    _, _, n = struct.unpack_from('<HHH', pe.d, goff)
    old_ids = [struct.unpack_from('<H', pe.d, goff + 6 + 14 * i + 12)[0] for i in range(n)]
    # keep the exe's own list of sizes (e.g. 16, 32, 48, 256) and take the matching image from the new icon
    old_sizes = [struct.unpack_from('<B', pe.d, goff + 6 + 14 * i)[0] or 256 for i in range(n)]
    by = {(im['w'] or 256): im for im in imgs}
    use = []
    for sz in old_sizes:
        best = by.get(sz) or min(imgs, key=lambda im: abs((im['w'] or 256) - sz))
        use.append(best)
    # payload with all new images
    payload = b''.join(im['data'] + b'\0' * ((-len(im['data'])) % 8) for im in use)
    va = pe.add_section('.mycad', payload)
    pos = 0
    new_group = struct.pack('<HHH', 0, 1, len(use))
    for i, im in enumerate(use):
        iid = old_ids[i]
        deo = icons[iid]
        struct.pack_into('<II', pe.d, deo, va + pos, len(im['data']))
        new_group += struct.pack('<BBBBHHIH', im['w'], im['h'], im['cc'], 0, im['planes'], im['bpp'], len(im['data']), iid)
        pos += len(im['data']) + ((-len(im['data'])) % 8)
    assert len(new_group) <= gsize, 'icon group grew'
    pe.d[goff:goff + len(new_group)] = new_group
    struct.pack_into('<I', pe.d, gdeo + 4, len(new_group))
    # other icon groups (if any) are left alone
    return len(use)


def set_strings(pe, repl):
    """repl: {key: value} for StringFileInfo entries; values must not be longer than the existing ones."""
    L = pe.leaves()
    done = []
    for p, deo in L:
        if p[0] != RT_VERSION:
            continue
        rva, size = pe.entry(deo)
        o = pe.off(rva)
        blob = pe.d[o:o + size]
        for k, v in repl.items():
            kb = (k + '\0').encode('utf-16le')
            i = blob.find(kb)
            if i < 0:
                continue
            # String struct: wLength, wValueLength, wType, szKey, padding, Value
            so = i - 6
            wlen, wvlen, wtype = struct.unpack_from('<HHH', blob, so)
            vo = i + len(kb)
            vo += (-(vo - so)) % 4  # 32-bit alignment relative to the struct start (struct starts aligned)
            old_chars = wvlen
            if len(v) + 1 > old_chars:
                continue  # does not fit in place: keep the original text
            nv = v
            enc = (nv + '\0').encode('utf-16le')
            blob[vo:vo + old_chars * 2] = enc + b'\0' * (old_chars * 2 - len(enc))
            done.append(k)
        pe.d[o:o + size] = blob
    return done


if __name__ == '__main__':
    exe, ico, outp = sys.argv[1:4]
    pe = PE(open(exe, 'rb').read())
    signed = pe.strip_signature()
    n = set_icon(pe, ico)
    s = set_strings(pe, {'FileDescription': 'MyCAD', 'ProductName': 'MyCAD', 'CompanyName': 'Myformulas',
                         'InternalName': 'MyCAD', 'OriginalFilename': 'MyCAD.exe', 'LegalCopyright': '(c) 2026 Hoang Le Minh'})
    open(outp, 'wb').write(pe.d)
    print('signature removed' if signed else 'no signature', '| icons replaced:', n, '| strings:', ', '.join(s))
