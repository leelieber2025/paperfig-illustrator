/* Scientific geometry and vector scale bars. Loaded by bitmap.jsx. See LICENSE. */
function sciBitmapParseJSON(text) {
    var s = String(text == null ? "" : text);
    var at = 0;
    var len = s.length;
    function skipWs() {
        var c;
        while (at < len) {
            c = s.charCodeAt(at);
            if (c === 32 || c === 9 || c === 10 || c === 13) { at += 1; } else { break; }
        }
    }
    function parseString() {
        var out = "", ch, hex;
        if (s.charAt(at) !== "\"") { throw new Error("Invalid JSON string"); }
        at += 1;
        while (at < len) {
            ch = s.charAt(at);
            at += 1;
            if (ch === "\"") { return out; }
            if (ch === "\\") {
                if (at >= len) { throw new Error("Unterminated JSON escape"); }
                ch = s.charAt(at);
                at += 1;
                if (ch === "\"" || ch === "\\" || ch === "/") { out += ch; }
                else if (ch === "b") { out += "\b"; }
                else if (ch === "f") { out += "\f"; }
                else if (ch === "n") { out += "\n"; }
                else if (ch === "r") { out += "\r"; }
                else if (ch === "t") { out += "\t"; }
                else if (ch === "u") {
                    hex = s.substr(at, 4);
                    if (!/^[0-9a-fA-F]{4}$/.test(hex)) { throw new Error("Invalid JSON unicode escape"); }
                    out += String.fromCharCode(parseInt(hex, 16));
                    at += 4;
                } else {
                    throw new Error("Invalid JSON escape");
                }
            } else {
                out += ch;
            }
        }
        throw new Error("Unterminated JSON string");
    }
    function parseNumber() {
        var start = at, m, num;
        m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(s.substr(start));
        if (!m) { throw new Error("Invalid JSON number"); }
        at += m[0].length;
        num = Number(m[0]);
        if (!isFinite(num)) { throw new Error("Invalid JSON number"); }
        return num;
    }
    function parseArray() {
        var arr = [];
        at += 1;
        skipWs();
        if (at < len && s.charAt(at) === "]") { at += 1; return arr; }
        while (at < len) {
            arr.push(parseValue());
            skipWs();
            if (s.charAt(at) === ",") { at += 1; skipWs(); continue; }
            if (s.charAt(at) === "]") { at += 1; return arr; }
            throw new Error("Invalid JSON array");
        }
        throw new Error("Unterminated JSON array");
    }
    function parseObject() {
        var obj = {}, key;
        at += 1;
        skipWs();
        if (at < len && s.charAt(at) === "}") { at += 1; return obj; }
        while (at < len) {
            skipWs();
            key = parseString();
            skipWs();
            if (s.charAt(at) !== ":") { throw new Error("Expected ':' in JSON object"); }
            at += 1;
            obj[key] = parseValue();
            skipWs();
            if (s.charAt(at) === ",") { at += 1; skipWs(); continue; }
            if (s.charAt(at) === "}") { at += 1; return obj; }
            throw new Error("Invalid JSON object");
        }
        throw new Error("Unterminated JSON object");
    }
    function parseValue() {
        var ch;
        skipWs();
        if (at >= len) { throw new Error("Unexpected end of JSON"); }
        ch = s.charAt(at);
        if (ch === "{") { return parseObject(); }
        if (ch === "[") { return parseArray(); }
        if (ch === "\"") { return parseString(); }
        if (ch === "-" || (ch >= "0" && ch <= "9")) { return parseNumber(); }
        if (s.substr(at, 4) === "true") { at += 4; return true; }
        if (s.substr(at, 5) === "false") { at += 5; return false; }
        if (s.substr(at, 4) === "null") { at += 4; return null; }
        throw new Error("Unexpected token in JSON");
    }
    var val = parseValue();
    skipWs();
    if (at !== len) { throw new Error("Trailing characters in JSON"); }
    return val;
}
function sciBitmapReadImageIdTag(item) {
    var note = "", idx, end, jsonText, parsed;
    try { note = String(item && item.note || ""); } catch (ignore) { return null; }
    idx = note.indexOf("SCI_IMG_ID:");
    if (idx < 0) { return null; }
    jsonText = note.substr(idx + 11);
    end = jsonText.indexOf("\n");
    if (end >= 0) { jsonText = jsonText.substr(0, end); }
    try {
        parsed = sciBitmapParseJSON(jsonText);
        if (parsed && parsed.id) { return parsed; }
    } catch (ignoreParse) {}
    return null;
}
function sciBitmapWriteImageIdTag(item, id, uuid) {
    var note = "", tag = "SCI_IMG_ID:" + sciBitmapJSON({ id: String(id), uuid: String(uuid || "") }), lines, out = [], i, replaced = false;
    try { note = String(item && item.note || ""); } catch (ignore) { return; }
    if (note.indexOf("SCI_IMG_ID:") >= 0) {
        lines = note.split("\n");
        for (i = 0; i < lines.length; i += 1) {
            if (lines[i].indexOf("SCI_IMG_ID:") === 0) {
                if (!replaced) { out.push(tag); replaced = true; }
            } else {
                out.push(lines[i]);
            }
        }
        note = out.join("\n");
    } else {
        note = note ? (note + "\n" + tag) : tag;
    }
    try { item.note = note; } catch (ignoreWrite) {}
}
function sciBitmapRetagOneOverlay(g, oldId, newId) {
    var noteText, prefix, parsed;
    try {
        noteText = String(g && g.note || "");
        prefix = "";
        if (noteText.indexOf("SCI_SCALE_V1:") === 0) { prefix = "SCI_SCALE_V1:"; }
        else if (noteText.indexOf("SCI_FIGLABEL_V1:") === 0) { prefix = "SCI_FIGLABEL_V1:"; }
        else if (noteText.indexOf("SCI_INSET_V1:") === 0) { prefix = "SCI_INSET_V1:"; }
        if (!prefix) { return; }
        parsed = sciBitmapParseJSON(noteText.substr(prefix.length));
        if (parsed && parsed.imageId === oldId) {
            parsed.imageId = newId;
            g.note = prefix + sciBitmapJSON(parsed);
        }
    } catch (ignoreSib) {}
}
function sciBitmapRetagOwnedOverlays(item, oldId, newId) {
    var p, guard = 0;
    if (!item || !oldId || !newId || oldId === newId) { return; }
    try { p = item.parent; } catch (ignore) { return; }
    while (p && p.typename === "GroupItem" && guard < 32) {
        /* Stop before a group that also holds another figure. */
        if (sciBitmapGroupContainsOtherBitmap(p, item)) { break; }
        sciBitmapRetagSiblingOverlay(p, oldId, newId);
        try { p = p.parent; } catch (ignoreP) { break; }
        guard += 1;
    }
}
function sciBitmapRetagSiblingOverlay(parentGroup, oldId, newId) {
    var items, i;
    if (!parentGroup || parentGroup.typename !== "GroupItem") { return; }
    try { items = parentGroup.groupItems; } catch (ignore) { items = null; }
    if (items) {
        for (i = 0; i < items.length; i += 1) { sciBitmapRetagOneOverlay(items[i], oldId, newId); }
    }
    try { items = parentGroup.pageItems; } catch (ignorePage) { items = null; }
    if (items) {
        for (i = 0; i < items.length; i += 1) {
            if (items[i] && items[i].typename === "GroupItem") { sciBitmapRetagOneOverlay(items[i], oldId, newId); }
        }
    }
}
function sciBitmapPeekImageId(item) {
    var curUuid = "", tag;
    if (!item) { return ""; }
    try { if (item.uuid != null) { curUuid = String(item.uuid); } } catch (ignore) {}
    tag = sciBitmapReadImageIdTag(item);
    if (!tag || !tag.id) { return ""; }
    /* A copied note still carries the source uuid. Do not treat that id as this item's. */
    if (curUuid && tag.uuid && tag.uuid !== curUuid) { return ""; }
    return String(tag.id);
}
function sciBitmapEnsureImageId(item) {
    var curUuid = "", tag, newId;
    if (!item) { return ""; }
    try { if (item.uuid != null) { curUuid = String(item.uuid); } } catch (ignore) {}
    tag = sciBitmapReadImageIdTag(item);
    if (tag && tag.id) {
        if (curUuid && tag.uuid && tag.uuid !== curUuid) {
            /* Duplicated item: Illustrator copied item.note onto a new uuid. Mint a fresh ID. */
            newId = "img_" + (new Date().getTime()) + "_" + Math.floor(Math.random() * 1000000);
            sciBitmapWriteImageIdTag(item, newId, curUuid);
            try { sciBitmapRetagOwnedOverlays(item, tag.id, newId); } catch (ignoreRetag) {}
            return newId;
        }
        if (curUuid && !tag.uuid) {
            sciBitmapWriteImageIdTag(item, tag.id, curUuid);
        }
        return String(tag.id);
    }
    newId = "img_" + (new Date().getTime()) + "_" + Math.floor(Math.random() * 1000000);
    sciBitmapWriteImageIdTag(item, newId, curUuid);
    return newId;
}
function sciBitmapTransferImageId(oldItem, newItem) {
    var id, newUuid = "";
    if (!oldItem || !newItem) { return ""; }
    id = sciBitmapEnsureImageId(oldItem);
    try { if (newItem.uuid != null) { newUuid = String(newItem.uuid); } } catch (ignore) {}
    sciBitmapWriteImageIdTag(newItem, id, newUuid);
    return id;
}
function sciBitmapGroupNote(group) {
    try { return String(group && group.note || ""); } catch (ignore) { return ""; }
}
function sciBitmapGroupContainsOtherBitmap(group, item) {
    return sciBitmapGroupHasOtherBitmap(group, item, 0);
}
function sciBitmapGroupHasOtherBitmap(group, item, depth) {
    var items, i, ch, note;
    if (!group || group.typename !== "GroupItem" || depth > 32) { return false; }
    try { items = group.pageItems; } catch (ignore) { return false; }
    if (!items) { return false; }
    for (i = 0; i < items.length; i += 1) {
        ch = items[i];
        if (!ch || ch === item) { continue; }
        if (ch.typename === "PlacedItem" || ch.typename === "RasterItem") { return true; }
        if (ch.typename !== "GroupItem") { continue; }
        note = sciBitmapGroupNote(ch);
        /* The inset's own placed image is this figure's overlay, not another figure. */
        if (note.indexOf("SCI_INSET_V1:") === 0) { continue; }
        if (sciBitmapGroupHasOtherBitmap(ch, item, depth + 1)) { return true; }
    }
    return false;
}
function sciBitmapGroupContainsItem(group, item) {
    var p = item, guard = 0;
    if (!group || !item) { return false; }
    try {
        while (p && guard < 32) {
            if (p === group) { return true; }
            p = p.parent;
            guard += 1;
        }
    } catch (ignore) {}
    return false;
}
function sciBitmapOverlayBelongsToOther(group, item) {
    var p, guard = 0;
    if (!group || !item) { return false; }
    try { p = group.parent; } catch (ignore2) { return false; }
    while (p && p.typename === "GroupItem" && guard < 32) {
        /* A figure group that also holds this image is not someone else's overlay. */
        if (sciBitmapGroupContainsOtherBitmap(p, item) && !sciBitmapGroupContainsItem(p, item)) { return true; }
        try { p = p.parent; } catch (ignore3) { break; }
        guard += 1;
    }
    return false;
}
function sciBitmapOutermostClipGroup(item) {
    var p, guard = 0, clip = null;
    if (!item) { return null; }
    try { p = item.parent; } catch (ignore) { return null; }
    while (p && p.typename === "GroupItem" && guard < 32) {
        try { if (p.clipped) { clip = p; } } catch (ignoreC) {}
        try { p = p.parent; } catch (ignoreP) { break; }
        guard += 1;
    }
    return clip;
}
function sciBitmapNestOverlay(item, overlay) {
    var originalParent = null, wrapper = null, imageMoved = false, clip = null, clipParent = null, clipMoved = false;
    if (!item || !overlay) { return { originalParent: null, wrapper: null, imageMoved: false }; }
    try { originalParent = item.parent; } catch (ignoreP) {}
    /* A clipping mask hides anything placed beside the image inside that group. */
    clip = sciBitmapOutermostClipGroup(item);
    if (clip && overlay.move) {
        try { clipParent = clip.parent; } catch (ignoreCP) { clipParent = null; }
        if (clipParent && clipParent.typename === "Layer" && clip.move) {
            try {
                wrapper = app.activeDocument.groupItems.add();
                wrapper.name = "SCI image";
                if (wrapper.move) { wrapper.move(clip, ElementPlacement.PLACEBEFORE); }
                clip.move(wrapper, ElementPlacement.PLACEATEND);
                clipMoved = true;
                overlay.move(clip, ElementPlacement.PLACEAFTER);
            } catch (ignoreWrap) {
                if (clipMoved && wrapper && clip.move) {
                    try { clip.move(wrapper, ElementPlacement.PLACEBEFORE); } catch (ignoreBack) {}
                }
                if (wrapper) { try { wrapper.remove(); } catch (ignoreRm) {} }
                wrapper = null;
                clipMoved = false;
                try { overlay.move(clip, ElementPlacement.PLACEAFTER); } catch (ignoreClip) {}
            }
        } else {
            try { overlay.move(clip, ElementPlacement.PLACEAFTER); } catch (ignoreClip) {}
        }
        try { if (overlay.zOrder) { overlay.zOrder(ZOrderMethod.BRINGTOFRONT); } } catch (ignoreZ) {}
        return { originalParent: originalParent, wrapper: wrapper, imageMoved: false, clip: clip, clipWrapped: !!(wrapper && clipMoved) };
    }
    if (originalParent && originalParent.typename === "Layer" && item.move && overlay.move) {
        try {
            wrapper = app.activeDocument.groupItems.add();
            wrapper.name = "SCI image";
            if (wrapper.move) { wrapper.move(item, ElementPlacement.PLACEBEFORE); }
            item.move(wrapper, ElementPlacement.PLACEATEND);
            imageMoved = true;
        } catch (ignoreWrap) {
            if (wrapper) { try { wrapper.remove(); } catch (ignoreRm) {} }
            wrapper = null;
            imageMoved = false;
        }
    }
    try { if (overlay.move) { overlay.move(item, ElementPlacement.PLACEAFTER); } } catch (ignoreMove) {}
    try { if (overlay.zOrder) { overlay.zOrder(ZOrderMethod.BRINGTOFRONT); } } catch (ignoreZ) {}
    return { originalParent: originalParent, wrapper: wrapper, imageMoved: imageMoved };
}
function sciBitmapUnnestOverlay(item, nest) {
    if (!nest) { return; }
    if (nest.clipWrapped && nest.wrapper && nest.clip && nest.clip.move) {
        try { nest.clip.move(nest.wrapper, ElementPlacement.PLACEBEFORE); } catch (ignoreMv) {}
        try { nest.wrapper.remove(); } catch (ignoreRm) {}
        return;
    }
    if (!nest.imageMoved || !item) { return; }
    try {
        if (nest.wrapper && item.move) { item.move(nest.wrapper, ElementPlacement.PLACEBEFORE); }
    } catch (ignoreMv) {}
    if (nest.wrapper) { try { nest.wrapper.remove(); } catch (ignoreRm) {} }
}
function sciBitmapOverlayMatches(note, imageId, objectKey, keyField) {
    if (!note) { return false; }
    if (note.imageId && imageId) { return note.imageId === imageId; }
    return note[keyField || "objectKey"] === objectKey;
}
function sciBitmapCorners(item) {
    var box=item.boundingBox,m=sciBitmapMatrixValues(item);
    if(!box || m.length!==6) { throw new Error('This object does not expose its intrinsic placed bounds.'); }
    var points=[[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]],out=[],i;
    for(i=0;i<4;i++) {out.push([m[0]*points[i][0]+m[2]*points[i][1]+m[4],m[1]*points[i][0]+m[3]*points[i][1]+m[5]]);}
    var minX=out[0][0],maxY=out[0][1];for(i=1;i<4;i++){minX=Math.min(minX,out[i][0]);maxY=Math.max(maxY,out[i][1]);}
    var bounds=item.geometricBounds,dx=bounds[0]-minX,dy=bounds[1]-maxY;
    for(i=0;i<4;i++){out[i][0]+=dx;out[i][1]+=dy;}return out;
}
function sciBitmapFitCorners(item,wanted) {
    var box=item.boundingBox,m=sciBitmapMatrixValues(item),w=box[2]-box[0],h=box[3]-box[1];
    if(!w||!h)throw new Error('Invalid intrinsic frame');
    /* Align wanted (in geometricBounds space) into matrix space by removing the current (dx, dy) ruler/origin offset. */
    var curPts=[[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]],minX,maxY,ci,px,py,dx=0,dy=0,targetWanted=wanted;
    for(ci=0;ci<4;ci++){px=m[0]*curPts[ci][0]+m[2]*curPts[ci][1]+m[4];py=m[1]*curPts[ci][0]+m[3]*curPts[ci][1]+m[5];if(ci===0){minX=px;maxY=py;}else{minX=Math.min(minX,px);maxY=Math.max(maxY,py);}}
    try{var curB=item.geometricBounds;dx=curB[0]-minX;dy=curB[1]-maxY;}catch(ignoreOff){}
    if(Math.abs(dx)>1e-6||Math.abs(dy)>1e-6){targetWanted=[];for(ci=0;ci<4;ci++){targetWanted.push([wanted[ci][0]-dx,wanted[ci][1]-dy]);}}
    var a=(targetWanted[1][0]-targetWanted[0][0])/w,b=(targetWanted[1][1]-targetWanted[0][1])/w,c=(targetWanted[3][0]-targetWanted[0][0])/h,d=(targetWanted[3][1]-targetWanted[0][1])/h;
    var tx=targetWanted[0][0]-a*box[0]-c*box[1],ty=targetWanted[0][1]-b*box[0]-d*box[1],det=m[0]*m[3]-m[1]*m[2];
    if(Math.abs(det)<1e-12)throw new Error('Singular artwork transform');
    var ia=m[3]/det,ib=-m[1]/det,ic=-m[2]/det,id=m[0]/det,itx=-(ia*m[4]+ic*m[5]),ity=-(ib*m[4]+id*m[5]);
    var delta=app.getIdentityMatrix();delta.mValueA=a*ia+c*ib;delta.mValueB=b*ia+d*ib;delta.mValueC=a*ic+c*id;delta.mValueD=b*ic+d*id;delta.mValueTX=a*itx+c*ity+tx;delta.mValueTY=b*itx+d*ity+ty;
    item.transform(delta,true,true,true,true,100,Transformation.DOCUMENTORIGIN);
    var actual=sciBitmapCorners(item);for(var i=0;i<4;i++)if(Math.abs(actual[i][0]-wanted[i][0])>0.05||Math.abs(actual[i][1]-wanted[i][1])>0.05)throw new Error('Illustrator changed the placed frame unexpectedly');
}
function sciBitmapRelinkExact(item,file) {
    var wanted=sciBitmapCorners(item),original=item.file;
    try{item.relink(file);sciBitmapFitCorners(item,wanted);}catch(e){try{item.relink(original);sciBitmapFitCorners(item,wanted);}catch(rollback){throw new Error(e.message+'; rollback failed: '+rollback.message+' — use Undo and inspect the object.');}throw e;}
}
function sciBitmapScaleBar(lockJson,specJson) {
    var group=null,wrapper=null,item=null,originalParent=null,imageMoved=false,rollbackFailed=false,committed=false;
    try {
        var info=sciBitmapAssertLock(lockJson),selected=sciBitmapCollectBitmaps(app.activeDocument.selection,false,[]),entry=selected[0],s=sciBitmapParseJSON(specJson);
        if(selected.length!==1)throw new Error('Select exactly one image for its scale bar');
        item=entry.item;
        if(item.typename!=='PlacedItem')throw new Error('Scale bar requires a linked placed image');
        originalParent=item.parent;
        var ancestor=originalParent;
        while(ancestor&&ancestor.typename==='GroupItem'){
            if(ancestor.clipped)throw new Error('Scale bar cannot be grouped inside a clipping group');
            ancestor=ancestor.parent;
        }
        if(!originalParent||(originalParent.typename!=='GroupItem'&&originalParent.typename!=='Layer'))throw new Error('Unsupported image parent for scale bar grouping');
        var includeText=s.includeText!==false;
        if(!(s.fraction>0&&s.fraction<0.9)||!(s.lineWidth>0&&s.lineWidth<=20)||!(s.margin>=0&&s.margin<=200))throw new Error('Invalid scale bar settings');
        if(includeText&&!(s.fontSize>=4&&s.fontSize<=72))throw new Error('Invalid scale bar settings');
        var textPad=includeText?(Number(s.fontSize)||9)+4:Math.max(Number(s.lineWidth)||1.5,2);
        var p=sciBitmapCorners(item),ux=p[1][0]-p[0][0],uy=p[1][1]-p[0][1],vx=p[3][0]-p[0][0],vy=p[3][1]-p[0][1],w=Math.sqrt(ux*ux+uy*uy),h=Math.sqrt(vx*vx+vy*vy);
        /* Prefer AI Y-up geometricBounds for bottom-* when the frame is axis-aligned.
           Fresh linked items often expose BL-first sciBitmapCorners (V toward visual top),
           so UV y=1 ("bottom") would land at the top. */
        var start,end,b,left,top,right,bottom,frameW,frameH,barW,x0,lineY,placedBounds=false;
        try {
            b=item.geometricBounds;
            if(b&&isFinite(b[0])&&isFinite(b[1])&&isFinite(b[2])&&isFinite(b[3])){
                left=b[0];top=b[1];right=b[2];bottom=b[3];
                frameW=right-left;frameH=top-bottom;
                /* Axis-aligned only: U horizontal and V vertical so a horizontal bar matches source-X. */
                if(frameW>0.5&&frameH>0.5&&Math.abs(uy)<0.5&&Math.abs(vx)<0.5){
                    barW=frameW*s.fraction;
                    x0=s.position==='bottom-left'?left+s.margin:right-s.margin-barW;
                    lineY=bottom+s.margin+textPad;
                    if(!(x0>=left-0.01&&x0+barW<=right+0.01&&lineY>=bottom-0.01&&lineY<=top+0.01))throw new Error('Scale bar/margins do not fit inside this frame');
                    start=[x0,lineY];end=[x0+barW,lineY];placedBounds=true;
                }
            }
        }catch(boundsErr){
            if(boundsErr.message&&/Scale bar\/margins/.test(String(boundsErr.message)))throw boundsErr;
        }
        if(!placedBounds){
            var x=s.position==='bottom-left'?s.margin/w:1-s.margin/w-s.fraction;
            var topEdge=(p[0][1]+p[1][1])*0.5,botEdge=(p[2][1]+p[3][1])*0.5;
            var yBottom=topEdge>=botEdge?1:0;
            var y=yBottom===1?1-(s.margin+textPad)/h:(s.margin+textPad)/h;
            if(x<0||x+s.fraction>1||y<0||y>1)throw new Error('Scale bar/margins do not fit inside this frame');
            start=[p[0][0]+x*ux+y*vx,p[0][1]+x*uy+y*vy];end=[start[0]+s.fraction*ux,start[1]+s.fraction*uy];
        }
        var color=new RGBColor(),hex=String(s.color||'');if(!/^#[0-9a-f]{6}$/i.test(hex))throw new Error('Invalid scale bar color');color.red=parseInt(hex.substr(1,2),16);color.green=parseInt(hex.substr(3,2),16);color.blue=parseInt(hex.substr(5,2),16);
        // Keep the editable vector bar next to its image in the same group.
        var nameSuffix=includeText?String(s.label||''):(s.length!=null?String(s.length)+(s.unit==='um'?' \u00b5m':' '+String(s.unit||'')):'bar');
        group=app.activeDocument.groupItems.add();group.name='SCI scale \u00b7 '+nameSuffix;
        var line=group.pathItems.add();line.setEntirePath([start,end]);line.filled=false;line.stroked=true;line.strokeWidth=s.lineWidth;line.strokeColor=color;
        if(includeText){
            var label=group.textFrames.add();label.contents=String(s.label);label.textRange.characterAttributes.size=s.fontSize;sciBitmapApplyFigureType(label.textRange.characterAttributes,'','regular');label.textRange.characterAttributes.fillColor=color;
            label.position=[start[0]+(end[0]-start[0])/2-label.width/2,(start[1]+end[1])/2-(s.fontSize+2)];
        }
        // The text stays upright for readability; the line follows source-X, including rotation/shear.
        var imageId=sciBitmapEnsureImageId(item);
        group.note='SCI_SCALE_V1:'+sciBitmapJSON({imageId:imageId,objectKey:info.objectKey,sourcePath:info.sourcePath,calibration:s.calibration,displayPixelsX:s.displayPixelsX,length:s.length,unit:s.unit,includeText:includeText,corners:p,createdAt:(new Date()).toUTCString()});
        var old=[];for(var i=0;i<app.activeDocument.groupItems.length;i++){var g=app.activeDocument.groupItems[i];if(g===group)continue;if(sciBitmapOverlayBelongsToOther(g,item))continue;try{if(g.note&&g.note.indexOf('SCI_SCALE_V1:')===0){var note=sciBitmapParseJSON(g.note.substr(13));if(sciBitmapOverlayMatches(note,imageId,info.objectKey,'objectKey'))old.push(g);}}catch(ignore){}}
        if(originalParent.typename==='Layer'){
            wrapper=app.activeDocument.groupItems.add();wrapper.name='SCI image + scale';
            wrapper.move(item,ElementPlacement.PLACEBEFORE);
            item.move(wrapper,ElementPlacement.PLACEATEND);
            imageMoved=true;
        }
        group.move(item,ElementPlacement.PLACEAFTER);
        group.zOrder(ZOrderMethod.BRINGTOFRONT);
        committed=true;
        // Replace only a previous generated bar for this exact image.
        for(i=0;i<old.length;i++){try{old[i].remove();}catch(ignoreOldScale){}}
        try{app.redraw();}catch(ignoreRedraw){}
        return sciBitmapResult({ok:true,label:s.label,includeText:includeText,grouped:true});
    }catch(e){
        if(!committed){
            if(imageMoved){try{if(wrapper){item.move(wrapper,ElementPlacement.PLACEBEFORE);}else{item.move(originalParent,ElementPlacement.PLACEATEND);}}catch(rollback){rollbackFailed=true;e=new Error(e.message+'; image rollback failed — use Undo and inspect the image.');}}
            if(group){try{group.remove();}catch(ignoreGroup){}}
            if(wrapper&&!rollbackFailed){try{wrapper.remove();}catch(ignoreWrapper){}}
        }
        return sciBitmapFailure(e);
    }
}
function sciBitmapFontFaceFlags(fontStyle) {
    var style = String(fontStyle || '');
    return {
        bold: /bold|demi|semi|black|heavy/i.test(style),
        italic: /italic|oblique/i.test(style)
    };
}
function sciBitmapFigureFontFamilies() {
    try {
        var items = [], seen = {}, fonts = app.textFonts, i, font, family, style, name, key;
        for (i = 0; fonts && i < fonts.length; i++) {
            try {
                font = fonts[i];
                family = String(font.family || '');
                style = String(font.style || '');
                name = String(font.name || '');
            } catch (ignoreFont) { continue; }
            if (!family && !name) { continue; }
            key = name || (family + '\t' + style);
            if (seen[key]) { continue; }
            seen[key] = true;
            items.push({ name: name, family: family || name, style: style });
        }
        items.sort(function (a, b) {
            var af = String(a.family).toLowerCase(), bf = String(b.family).toLowerCase();
            if (af < bf) { return -1; }
            if (af > bf) { return 1; }
            af = String(a.style).toLowerCase(); bf = String(b.style).toLowerCase();
            if (af < bf) { return -1; }
            if (af > bf) { return 1; }
            return 0;
        });
        return sciBitmapResult({ ok: true, fonts: items });
    } catch (e) { return sciBitmapFailure(e); }
}
function sciBitmapFigureFont(name, style) {
    var fonts = app.textFonts, wanted = String(name || ''), bold = style === 'bold' || style === 'bold-italic', italic = style === 'italic' || style === 'bold-italic';
    var i, font, exact = null, family = '', matches = [], flags, fontStyle, styled = null, fallback = !wanted;
    if (!wanted) { wanted = 'Arial'; }
    for (i = 0; fonts && i < fonts.length; i++) {
        try { font = fonts[i]; } catch (ignoreFont) { continue; }
        if (String(font.name || '') === wanted) { exact = font; family = String(font.family || ''); break; }
    }
    for (i = 0; fonts && i < fonts.length; i++) {
        try { font = fonts[i]; fontStyle = String(font.style || ''); } catch (ignoreFont) { continue; }
        if (String(font.family || '') !== wanted && String(font.name || '') !== wanted && !(family && String(font.family || '') === family)) { continue; }
        matches.push(font);
        flags = sciBitmapFontFaceFlags(fontStyle);
        if (!styled && flags.bold === bold && flags.italic === italic) { styled = font; }
    }
    if (!matches.length) {
        /* 1.2.9: the default (scale-bar) font falls back to Helvetica, then Illustrator's current font. */
        if (fallback) { try { return sciBitmapFigureFont('Helvetica', style); } catch (ignoreHelvetica) { return null; } }
        throw new Error('Font is not installed: ' + wanted);
    }
    if (exact && !bold && !italic) { return exact; }
    if (styled) { return styled; }
    return exact || matches[0];
}
function sciBitmapApplyFigureType(attrs, name, style) {
    var bold = style === 'bold' || style === 'bold-italic', italic = style === 'italic' || style === 'bold-italic';
    var font = sciBitmapFigureFont(name, style), flags = { bold: false, italic: false };
    if (font) {
        attrs.textFont = font;
        flags = sciBitmapFontFaceFlags(font.style);
    }
    if (bold && !flags.bold) { attrs.fauxBold = true; }
    if (italic && !flags.italic) { attrs.fauxItalic = true; }
}
function sciBitmapFigureStains(group, s, bounds) {
    var positions = { 'top-left': 1, 'top-right': 1, 'bottom-left': 1, 'bottom-right': 1,
        'outside-top-left': 1, 'outside-top-right': 1, 'outside-bottom-left': 1, 'outside-bottom-right': 1 };
    var entries = s.stains || [], active = [], position = String(s.stainPosition || 'top-left');
    var size = Number(s.stainSize == null ? s.size : s.stainSize), style = String(s.stainStyle || 'regular');
    var margin = Number(s.stainMargin == null ? 8 : s.stainMargin);
    var vertical = Number(s.stainVerticalOffset == null ? 0 : s.stainVerticalOffset);
    var gap = Math.max(6, size * 0.5), totalWidth = 0, maxHeight = 0, i, entry, text, frame, width, height, x, y;
    if (!positions[position] || !(margin >= -200 && margin <= 200) || !(vertical >= -200 && vertical <= 200) ||
        !(size >= 4 && size <= 72) || !/^(regular|bold|italic|bold-italic)$/.test(style) || entries.length > 3) {
        throw new Error('Invalid staining label settings.');
    }
    for (i = 0; i < entries.length; i++) {
        entry = entries[i] || {};
        text = String(entry.text || '').replace(/^\s+|\s+$/g, '');
        if (!text) { continue; }
        if (text.length > 40 || /[\r\n]/.test(text) || !/^#[0-9a-f]{6}$/i.test(String(entry.color || ''))) {
            throw new Error('Invalid staining label text or color.');
        }
        frame = group.textFrames.add();
        frame.contents = text;
        frame.textRange.characterAttributes.size = size;
        frame.textRange.characterAttributes.fillColor = sciBitmapHexColor(entry.color);
        sciBitmapApplyFigureType(frame.textRange.characterAttributes, s.stainFont, style);
        width = Number(frame.width) || text.length * size * 0.7;
        height = Number(frame.height) || size * 1.2;
        active.push({ frame: frame, width: width });
        totalWidth += width;
        if (height > maxHeight) { maxHeight = height; }
    }
    if (!active.length) { return 0; }
    totalWidth += gap * (active.length - 1);
    x = /-right$/.test(position) ? Number(bounds[2]) - margin - totalWidth : Number(bounds[0]) + margin;
    if (position.indexOf('outside-top-') === 0) { y = Number(bounds[1]) + 8 + maxHeight + vertical; }
    else if (position.indexOf('outside-bottom-') === 0) { y = Number(bounds[3]) - 8 + vertical; }
    else if (position.indexOf('bottom-') === 0) { y = Number(bounds[3]) + 8 + maxHeight + vertical; }
    else { y = Number(bounds[1]) - 8 + vertical; }
    for (i = 0; i < active.length; i++) {
        active[i].frame.position = [x, y];
        x += active[i].width + gap;
    }
    return active.length;
}
function sciBitmapFigureLabel(lockJson, specJson) {
    var group = null, nest = null, committed = false;
    try {
        var info = sciBitmapAssertLock(lockJson), entry = sciBitmapFirstBitmapEntry(app.activeDocument.selection);
        var item = entry && entry.item, s = sciBitmapParseJSON(specJson), text = String(s.text || '').replace(/^\s+|\s+$/g, '');
        var positions = { 'top-left': 1, 'top-right': 1, 'bottom-left': 1, 'bottom-right': 1, 'outside-top-left': 1, 'outside-top-right': 1 };
        var size = Number(s.size), margin = Number(s.margin), verticalOffset = Number(s.verticalOffset == null ? 0 : s.verticalOffset), bounds, left, top, right, bottom, color, frame, width, height, x, y, stainCount, old = [], i, g, note;
        if (!item || (item.typename !== 'PlacedItem' && item.typename !== 'RasterItem')) { throw new Error('Figure label requires one image.'); }
        if (!text || text.length > 16 || /[\r\n]/.test(text)) { throw new Error('Enter a label of 1–16 characters.'); }
        if (!(size >= 4 && size <= 72) || !(margin >= -200 && margin <= 200) || !(verticalOffset >= -200 && verticalOffset <= 200) || !positions[s.position]) { throw new Error('Invalid figure label settings.'); }
        sciBitmapFigureFont(s.font, String(s.style || 'regular'));
        color = sciBitmapHexColor(s.color);
        bounds = item.geometricBounds;
        left = Number(bounds[0]); top = Number(bounds[1]); right = Number(bounds[2]); bottom = Number(bounds[3]);
        if (!(right > left && top > bottom)) { throw new Error('Invalid image bounds.'); }
        group = app.activeDocument.groupItems.add();
        group.name = 'SCI figure label \u00b7 ' + text;
        frame = group.textFrames.add();
        frame.contents = text;
        frame.textRange.characterAttributes.size = size;
        frame.textRange.characterAttributes.fillColor = color;
        sciBitmapApplyFigureType(frame.textRange.characterAttributes, s.font, String(s.style || 'regular'));
        width = Number(frame.width) || text.length * size * 0.7;
        height = Number(frame.height) || size * 1.2;
        x = /-right$/.test(s.position) ? right - margin - width : left + margin;
        y = s.position.indexOf('outside-') === 0 ? top + 8 + height + verticalOffset : (/^bottom-/.test(s.position) ? bottom + 8 + height + verticalOffset : top - 8 + verticalOffset);
        if (s.position.indexOf('outside-') !== 0 && (x < left - 0.01 || x + width > right + 0.01 || y > top + 0.01 || y - height < bottom - 0.01)) {
            throw new Error('Figure label does not fit inside this image.');
        }
        frame.position = [x, y];
        stainCount = sciBitmapFigureStains(group, s, bounds);
        var labelImageId = sciBitmapEnsureImageId(item);
        group.note = 'SCI_FIGLABEL_V1:' + sciBitmapJSON({ imageId: labelImageId, objectKey: info.objectKey, sourcePath: info.sourcePath, text: text, font: s.font || '', style: s.style || 'regular', size: size, margin: margin, verticalOffset: verticalOffset, position: s.position, color: s.color, stains: s.stains || [], stainFont: s.stainFont || '', stainStyle: s.stainStyle || 'regular', stainSize: s.stainSize == null ? size : s.stainSize, stainPosition: s.stainPosition || 'top-left', stainMargin: s.stainMargin == null ? 8 : s.stainMargin, stainVerticalOffset: s.stainVerticalOffset == null ? 0 : s.stainVerticalOffset });
        nest = sciBitmapNestOverlay(item, group);
        for (i = 0; i < app.activeDocument.groupItems.length; i++) {
            g = app.activeDocument.groupItems[i];
            if (g === group) { continue; }
            if (sciBitmapOverlayBelongsToOther(g, item)) { continue; }
            try {
                if (g.note && g.note.indexOf('SCI_FIGLABEL_V1:') === 0) {
                    note = sciBitmapParseJSON(g.note.substr(16));
                    if (sciBitmapOverlayMatches(note, labelImageId, info.objectKey, 'objectKey')) { old.push(g); }
                }
            } catch (ignore) {}
        }
        for (i = 0; i < old.length; i++) { try { old[i].remove(); } catch (ignoreOldLabel) {} }
        committed = true;
        try { app.redraw(); } catch (ignoreRedrawLabel) {}
        return sciBitmapResult({ ok: true, text: text, position: s.position, stainCount: stainCount });
    } catch (e) {
        if (!committed) {
            try { sciBitmapUnnestOverlay(item, nest); } catch (ignoreUnnest) {}
            if (group) { try { group.remove(); } catch (ignoreRemove) {} }
        }
        return sciBitmapFailure(e);
    }
}
/*
 * Inset. Crops are already written in source-file pixels.
 * Places a new linked image (no resample of µm/px), a vector frame on the
 * original quad, optional leaders, and an optional scale bar on the inset.
 * Replaces a previous SCI_INSET_V1 group for the same parent objectKey.
 */
function sciBitmapHexColor(hex) {
    var color = new RGBColor();
    var h = String(hex || '');
    if (!/^#[0-9a-f]{6}$/i.test(h)) { throw new Error('Invalid hex color'); }
    color.red = parseInt(h.substr(1, 2), 16);
    color.green = parseInt(h.substr(3, 2), 16);
    color.blue = parseInt(h.substr(5, 2), 16);
    return color;
}
function sciBitmapStrokePath(path, style) {
    path.filled = false;
    path.stroked = true;
    path.strokeWidth = style.weight;
    path.strokeColor = sciBitmapHexColor(style.color);
    try { path.strokeDashes = style.dashes && style.dashes.length ? style.dashes : []; } catch (ignoreDash) {}
    try {
        if (typeof StrokeJoin !== 'undefined') {
            if (style.corner === 'round') { path.strokeJoin = StrokeJoin.ROUNDENDJOIN; }
            else if (style.corner === 'bevel') { path.strokeJoin = StrokeJoin.BEVELENDJOIN; }
            else { path.strokeJoin = StrokeJoin.MITERENDJOIN; }
        }
    } catch (ignoreJoin) {}
    try {
        if (style.corner === 'round' && typeof StrokeCap !== 'undefined') { path.strokeCap = StrokeCap.ROUNDENDCAP; }
    } catch (ignoreCap) {}
}
function sciBitmapQuadBounds(quad) {
    var i, left = quad[0][0], right = quad[0][0], top = quad[0][1], bottom = quad[0][1];
    for (i = 1; i < quad.length; i++) {
        if (quad[i][0] < left) { left = quad[i][0]; }
        if (quad[i][0] > right) { right = quad[i][0]; }
        if (quad[i][1] > top) { top = quad[i][1]; }
        if (quad[i][1] < bottom) { bottom = quad[i][1]; }
    }
    return { left: left, top: top, right: right, bottom: bottom, width: right - left, height: top - bottom };
}
function sciBitmapQuadAxisAligned(quad) {
    var i, dx, dy;
    for (i = 0; i < 4; i++) {
        dx = Math.abs(quad[(i + 1) % 4][0] - quad[i][0]);
        dy = Math.abs(quad[(i + 1) % 4][1] - quad[i][1]);
        if (Math.min(dx, dy) > 0.75) { return false; }
    }
    return true;
}
function sciBitmapFileNyToCornerNy(corners, fileNy) {
    /* fileNy 0 = top of raster file. boundingBox×matrix corner order can put
       corner[0] at visual bottom; map file Y onto the visually upper edge.
       At 90°/270° rotation (topEdge ≈ botEdge), fall back to 2D cross product sign. */
    var topEdge = (corners[0][1] + corners[1][1]) * 0.5;
    var botEdge = (corners[2][1] + corners[3][1]) * 0.5;
    if (Math.abs(topEdge - botEdge) <= 0.05) {
        var ux = corners[1][0] - corners[0][0], uy = corners[1][1] - corners[0][1];
        var vx = corners[3][0] - corners[0][0], vy = corners[3][1] - corners[0][1];
        return (ux * vy - uy * vx) > 0 ? (1 - fileNy) : fileNy;
    }
    if (topEdge > botEdge) { return fileNy; }
    return 1 - fileNy;
}
function sciBitmapFileNormQuad(item, corners, fileCorners) {
    /* fileCorners: TL,TR,BR,BL in file UV (y=0 at file top). */
    var i, nx, ny, out = [], b, L, T, R, Btm, ux, uy, vx, vy;
    ux = corners[1][0] - corners[0][0]; uy = corners[1][1] - corners[0][1];
    vx = corners[3][0] - corners[0][0]; vy = corners[3][1] - corners[0][1];
    /* Only take the geometricBounds shortcut when unrotated & unflipped in X (ux > 0, uy ≈ 0, vx ≈ 0).
       90°/180°/270° rotations and horizontal flips are still axis-aligned but require corner-basis mapping. */
    if (sciBitmapQuadAxisAligned(corners) && ux > 0 && Math.abs(uy) <= 0.05 && Math.abs(vx) <= 0.05) {
        /* Axis-aligned upright: geometricBounds so file top → artboard top even when
           sciBitmapCorners is BL-first (ROI box otherwise sits too high / wrong). */
        try { b = item.geometricBounds; } catch (ignoreB) { b = null; }
        if (b && isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3])) {
            L = b[0]; T = b[1]; R = b[2]; Btm = b[3];
            for (i = 0; i < 4; i++) {
                nx = Number(fileCorners[i].x); ny = Number(fileCorners[i].y);
                out.push([L + nx * (R - L), T - ny * (T - Btm)]);
            }
            return out;
        }
    }
    for (i = 0; i < 4; i++) {
        nx = Number(fileCorners[i].x);
        ny = sciBitmapFileNyToCornerNy(corners, Number(fileCorners[i].y));
        out.push([corners[0][0] + nx * ux + ny * vx, corners[0][1] + nx * uy + ny * vy]);
    }
    return out;
}
function sciBitmapInsetFrame(group, quad, style) {
    var path, bounds, radius, doc;
    radius = Number(style.radius) || 0;
    if (style.corner === 'round' && radius > 0.05 && sciBitmapQuadAxisAligned(quad)) {
        bounds = sciBitmapQuadBounds(quad);
        if (radius > Math.min(bounds.width, bounds.height) / 2) { radius = Math.min(bounds.width, bounds.height) / 2; }
        doc = app.activeDocument;
        if (doc.pathItems && doc.pathItems.roundedRectangle) {
            path = doc.pathItems.roundedRectangle(bounds.top, bounds.left, bounds.width, bounds.height, radius, radius);
            try { path.move(group, ElementPlacement.PLACEATEND); } catch (ignoreMove) {}
            sciBitmapStrokePath(path, style);
            return path;
        }
    }
    path = group.pathItems.add();
    path.setEntirePath(quad);
    path.closed = true;
    sciBitmapStrokePath(path, style);
    return path;
}
function sciBitmapInsetNoteList() {
    var out = [], i, g, note;
    for (i = 0; i < app.activeDocument.groupItems.length; i++) {
        g = app.activeDocument.groupItems[i];
        try {
            if (g.note && g.note.indexOf('SCI_INSET_V1:') === 0) {
                note = sciBitmapParseJSON(g.note.substr(13));
                out.push({ group: g, note: note });
            }
        } catch (ignore) {}
    }
    return out;
}
function sciBitmapPlacedBoxMatches(placed, sizeW, sizeH) {
    var b, w, h, want;
    try {
        b = placed.geometricBounds;
        if (!b) { return false; }
        w = Math.abs(b[2] - b[0]);
        h = Math.abs(b[1] - b[3]);
        want = sizeW / sizeH;
        if (!(w > 0.5 && h > 0.5 && want > 0)) { return false; }
        return Math.abs((w / h) - want) / want < 0.04 && Math.abs(w - sizeW) / sizeW < 0.04 && Math.abs(h - sizeH) / sizeH < 0.04;
    } catch (ignoreBox) { return false; }
}
function sciBitmapApplyPlacedSize(placed, sizeW, sizeH) {
    var curW, curH, sx, sy, m, b, box;
    if (!(sizeW > 0.5) || !(sizeH > 0.5)) { return; }
    curW = 0;
    curH = 0;
    /* geometricBounds is the on-artboard box. A fresh place is often still
       square, and PlacedItem width/height (and a 2-arg resize) keep that
       aspect, so 4:3 and 16:9 insets collapsed to 1:1. Scale the matrix X
       basis and Y basis separately. */
    try {
        b = placed.geometricBounds;
        if (b && isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3])) {
            curW = Math.abs(b[2] - b[0]);
            curH = Math.abs(b[1] - b[3]);
        }
    } catch (ignoreB) {}
    if (!(curW > 0.5) || !(curH > 0.5)) {
        try {
            box = placed.boundingBox;
            if (box) {
                curW = Math.abs(box[2] - box[0]);
                curH = Math.abs(box[3] - box[1]);
            }
        } catch (ignoreBox) {}
    }
    if (!(curW > 0.5) || !(curH > 0.5)) {
        curW = Math.abs(Number(placed.width)) || sizeW;
        curH = Math.abs(Number(placed.height)) || sizeH;
    }
    sx = sizeW / curW;
    sy = sizeH / curH;
    if (!(sx > 0) || !(sy > 0) || !isFinite(sx) || !isFinite(sy)) { return; }
    var sized = false;
    try {
        m = placed.matrix;
        if (m && isFinite(m.mValueA) && isFinite(m.mValueD)) {
            m.mValueA = Number(m.mValueA) * sx;
            m.mValueB = Number(m.mValueB) * sx;
            m.mValueC = Number(m.mValueC) * sy;
            m.mValueD = Number(m.mValueD) * sy;
            placed.matrix = m;
            sized = true;
        }
    } catch (ignoreM) { sized = false; }
    if (sized && sciBitmapPlacedBoxMatches(placed, sizeW, sizeH)) { return; }
    try {
        if (typeof placed.resize === 'function') {
            placed.resize(100 * sx, 100 * sy, true, true, true, true, 100, Transformation.CENTER);
            if (sciBitmapPlacedBoxMatches(placed, sizeW, sizeH)) { return; }
        }
    } catch (ignoreR) {}
    try {
        placed.width = sizeW;
        placed.height = sizeH;
    } catch (ignoreWH) {}
}
function sciBitmapInset(lockJson, specJson) {
    var group = null, placed = null, nest = null, committed = false;
    try {
        var info = sciBitmapAssertLock(lockJson);
        var entry = sciBitmapFirstBitmapEntry(app.activeDocument.selection);
        var item = entry.item;
        var s = sciBitmapParseJSON(specJson);
        var corners, norm, gap, anchor, frameW, frameH, sizeW, sizeH, bounds, pos, file, quad, i;
        var frameStyle, leaderStyle, ux, uy, vx, vy, x0, y0, x1, y1;
        var scaleSkipped = false, old, oldPaths, pi, placedPath, notePath;
        if (item.typename !== 'PlacedItem' || !item.file) { throw new Error('Inset requires a linked placed image'); }
        if (!s || !s.norm || !s.file) { throw new Error('Invalid inset settings'); }
        norm = { x: Number(s.norm.x), y: Number(s.norm.y), w: Number(s.norm.w), h: Number(s.norm.h) };
        if (norm.x < 0) { norm.w = norm.w + norm.x; norm.x = 0; }
        if (norm.y < 0) { norm.h = norm.h + norm.y; norm.y = 0; }
        if (norm.x + norm.w > 1) { norm.w = 1 - norm.x; }
        if (norm.y + norm.h > 1) { norm.h = 1 - norm.y; }
        if (!(norm.w > 0.002 && norm.h > 0.002)) { throw new Error('Inset region is empty'); }
        frameStyle = s.frame || { weight: 1.5, color: '#ff0000', dashes: [], corner: 'miter', radius: 0 };
        if (!(frameStyle.weight > 0 && frameStyle.weight <= 20)) { throw new Error('Invalid inset settings'); }
        leaderStyle = s.leaders && s.leaders.enabled ? s.leaders : null;
        if (leaderStyle && !(leaderStyle.weight > 0 && leaderStyle.weight <= 20)) { throw new Error('Invalid inset settings'); }
        corners = sciBitmapCorners(item);
        ux = corners[1][0] - corners[0][0]; uy = corners[1][1] - corners[0][1];
        vx = corners[3][0] - corners[0][0]; vy = corners[3][1] - corners[0][1];
        frameW = Math.sqrt(ux * ux + uy * uy); frameH = Math.sqrt(vx * vx + vy * vy);
        gap = Number(s.gap); if (!(gap >= 0) || gap > 400) { gap = 12; }
        anchor = String(s.anchor || 'right');
        if (anchor !== 'left' && anchor !== 'right' && anchor !== 'above' && anchor !== 'below') { anchor = 'right'; }
        /* Left/right: match main image height and align top/bottom; width from crop aspect.
           Prefer rasterized pixel aspect so frame and inset content stay locked.
           Above/below: match main image width and align left/right; height from crop aspect. */
        var pw = Number(s.pixelWidth) || 0;
        var ph = Number(s.pixelHeight) || 0;
        var cropAspect = (pw > 0 && ph > 0) ? (pw / ph) : ((Number(norm.w) / Number(norm.h)) * (frameW / frameH));
        if (!(cropAspect > 0)) { throw new Error('Inset region is empty'); }
        if (anchor === 'left' || anchor === 'right') {
            sizeH = frameH;
            sizeW = sizeH * cropAspect;
        } else {
            sizeW = frameW;
            sizeH = sizeW / cropAspect;
        }
        if (!(sizeW > 0.5 && sizeH > 0.5)) { throw new Error('Inset region is empty'); }
        bounds = item.geometricBounds;
        if (anchor === 'left') { pos = [bounds[0] - gap - sizeW, bounds[1]]; }
        else if (anchor === 'above') { pos = [bounds[0], bounds[1] + gap + sizeH]; }
        else if (anchor === 'below') { pos = [bounds[0], bounds[3] - gap]; }
        else { pos = [bounds[2] + gap, bounds[1]]; }
        /* Prefer exact source-UV corners of the rasterized region (tight frame).
           File Y (0=file top) → artboard via geometricBounds / BL-first remap so
           the ROI box is not vertically offset from inset content. */
        if (s.frameCorners && s.frameCorners.length === 4) {
            quad = sciBitmapFileNormQuad(item, corners, s.frameCorners);
        } else {
            x0 = Number(norm.x); y0 = Number(norm.y); x1 = x0 + Number(norm.w); y1 = y0 + Number(norm.h);
            quad = sciBitmapFileNormQuad(item, corners, [
                { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }
            ]);
        }
        file = new File(String(s.file));
        if (!file.exists) { throw new Error('Replacement file does not exist: ' + s.file); }
        group = app.activeDocument.groupItems.add();
        var effectiveMag = (anchor === 'above' || anchor === 'below')
            ? sizeW / (Number(norm.w) * frameW)
            : sizeH / (Number(norm.h) * frameH);
        group.name = 'SCI inset · ' + (Math.round(effectiveMag * 100) / 100) + '×';
        try { item.__sciPlaceTarget = false; } catch (ignoreMark) {}
        placed = app.activeDocument.placedItems.add();
        try { placed.file = file; }
        catch (placeErr) {
            try { placed.remove(); } catch (ignoreRm) {}
            placed = null;
            throw new Error('Illustrator rejected linked file (path not accepted?): ' + file.fsName + ' — ' + (placeErr.message || placeErr));
        }
        sciBitmapApplyPlacedSize(placed, sizeW, sizeH);
        placed.position = pos;
        sciBitmapOrientInsetPlaced(placed, pos, item);
        /* Re-read bounds after place/orient so border + leaders share the pixel frame.
           A fresh place is often still square. Adopting that box turned every ratio into 1:1. */
        var live = sciBitmapInsetPlacedRect(placed, pos, sizeW, sizeH);
        var liveAspect = (live.sizeH > 0.5) ? (live.sizeW / live.sizeH) : cropAspect;
        if (live.sizeW > 0.5 && live.sizeH > 0.5 && Math.abs(liveAspect - cropAspect) / cropAspect < 0.08) {
            pos = live.pos; sizeW = live.sizeW; sizeH = live.sizeH;
        }
        try { placed.position = pos; } catch (ignorePin) {}
        try { placed.move(group, ElementPlacement.PLACEATBEGINNING); } catch (ignoreNest) {}
        sciBitmapInsetFrame(group, quad, frameStyle);
        /* Matching frame around the magnified inset (same stroke as ROI box). */
        sciBitmapInsetFrame(group, [
            [pos[0], pos[1]],
            [pos[0] + sizeW, pos[1]],
            [pos[0] + sizeW, pos[1] - sizeH],
            [pos[0], pos[1] - sizeH]
        ], frameStyle);
        if (leaderStyle) {
            var leaders = sciBitmapInsetLeaderSegs(quad, pos, sizeW, sizeH);
            for (i = 0; i < leaders.length; i++) {
                var line = group.pathItems.add();
                line.setEntirePath(leaders[i]);
                line.closed = false;
                sciBitmapStrokePath(line, leaderStyle);
            }
        }
        if (s.scaleBar) {
            try { sciBitmapInsetScale(group, placed, s.scaleBar); }
            catch (scaleErr) { scaleSkipped = true; }
        }
        var insetImageId = sciBitmapEnsureImageId(item);
        group.note = 'SCI_INSET_V1:' + sciBitmapJSON({
            imageId: insetImageId,
            parentKey: info.objectKey,
            placedPath: file.fsName,
            norm: { x: Number(norm.x), y: Number(norm.y), w: Number(norm.w), h: Number(norm.h) },
            effectiveMagnification: effectiveMag,
            anchor: anchor,
            createdAt: (new Date()).toUTCString()
        });
        nest = sciBitmapNestOverlay(item, group);
        old = sciBitmapInsetNoteList();
        oldPaths = [];
        for (i = 0; i < old.length; i++) {
            if (old[i].group === group) { continue; }
            if (sciBitmapOverlayBelongsToOther(old[i].group, item)) { continue; }
            if (old[i].note && sciBitmapOverlayMatches(old[i].note, insetImageId, info.objectKey, 'parentKey')) {
                if (old[i].note.placedPath) { oldPaths.push(String(old[i].note.placedPath)); }
                try { old[i].group.remove(); } catch (ignoreOld) {}
            }
        }
        if (app.activeDocument.placedItems) {
            for (pi = app.activeDocument.placedItems.length - 1; pi >= 0; pi--) {
                var cand = app.activeDocument.placedItems[pi];
                if (!cand || cand === placed || cand === item) { continue; }
                placedPath = '';
                try { placedPath = String(cand.file && (cand.file.fsName || cand.file) || ''); } catch (ignoreP) {}
                for (i = 0; i < oldPaths.length; i++) {
                    notePath = oldPaths[i];
                    if (placedPath && notePath && sciBitmapPathsEqual(placedPath, notePath) && !sciBitmapPathsEqual(notePath, String(file.fsName))) {
                        try { cand.remove(); } catch (ignorePr) {}
                        break;
                    }
                }
            }
        }
        try { app.activeDocument.selection = [item]; } catch (ignoreSel) {}
        try { app.redraw(); } catch (ignoreRedraw) {}
        committed = true;
        return sciBitmapResult({ ok: true, effectiveMagnification: effectiveMag, anchor: anchor, placedPath: file.fsName, scaleBar: s.scaleBar && !scaleSkipped, scaleSkipped: scaleSkipped, widthPt: sizeW, heightPt: sizeH });
    } catch (e) {
        if (!committed) {
            try { sciBitmapUnnestOverlay(item, nest); } catch (ignoreUnnest) {}
            if (placed) { try { placed.remove(); } catch (ignoreP2) {} }
            if (group) { try { group.remove(); } catch (ignoreG) {} }
        }
        return sciBitmapFailure(e);
    }
}
function sciBitmapOrientInsetPlaced(placed, pos, mainItem) {
    /* AI linked rasters place with inherent det < 0 (Y-up artboard vs Y-down
       file pixels) — same as sciBitmapPlaceUprightCrop. Blind resize(100,-100)
       inverted those upright crops (ROI yellow-at-bottom → inset yellow-at-top).
       Only flip when the fresh place came out with det > 0 (wrong reflection).
       mainItem kept for call-site compatibility. */
    try {
        var m = sciBitmapMatrixValues(placed);
        var det = m[0] * m[3] - m[1] * m[2];
        if (det > 0 && typeof placed.resize === 'function') {
            placed.resize(100, -100);
        }
    } catch (ignoreR) {}
    try { placed.position = pos; } catch (ignoreP) {}
}
function sciBitmapInsetPlacedRect(placed, fallbackPos, fallbackW, fallbackH) {
    /* Prefer live geometricBounds so the inset stroke / leaders match pixels. */
    try {
        var b = placed.geometricBounds;
        var w, h;
        if (b && isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3])) {
            w = b[2] - b[0];
            h = b[1] - b[3];
            if (w > 0.5 && h > 0.5) {
                return { pos: [b[0], b[1]], sizeW: w, sizeH: h };
            }
        }
    } catch (ignoreB) {}
    return { pos: fallbackPos, sizeW: fallbackW, sizeH: fallbackH };
}
function sciBitmapInsetLeaderSegs(frameQuad, pos, sizeW, sizeH) {
    var inset = [[pos[0], pos[1]], [pos[0] + sizeW, pos[1]], [pos[0] + sizeW, pos[1] - sizeH], [pos[0], pos[1] - sizeH]];
    var fc = [0, 0], ic = [0, 0], i, dx, dy, fo, io, fA, fB, iA, iB, pairA, pairB;
    function dist2(a, b) {
        var x = a[0] - b[0], y = a[1] - b[1];
        return x * x + y * y;
    }
    function segmentsCross(a, b) {
        function cross(o, p, q) { return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]); }
        var d1 = cross(a[0], a[1], b[0]), d2 = cross(a[0], a[1], b[1]);
        var d3 = cross(b[0], b[1], a[0]), d4 = cross(b[0], b[1], a[1]);
        return d1 * d2 < 0 && d3 * d4 < 0;
    }
    function scoreList(pts, ox, oy, sx, sy) {
        var order = [], a, b, k, tmp;
        for (k = 0; k < 4; k++) { order.push({ i: k, s: (pts[k][0] - ox) * sx + (pts[k][1] - oy) * sy }); }
        for (a = 0; a < 4; a++) { for (b = a + 1; b < 4; b++) { if (order[b].s > order[a].s) { tmp = order[a]; order[a] = order[b]; order[b] = tmp; } } }
        return order;
    }
    for (i = 0; i < 4; i++) {
        fc[0] += frameQuad[i][0]; fc[1] += frameQuad[i][1];
        ic[0] += inset[i][0]; ic[1] += inset[i][1];
    }
    fc[0] /= 4; fc[1] /= 4; ic[0] /= 4; ic[1] /= 4;
    dx = ic[0] - fc[0]; dy = ic[1] - fc[1];
    fo = scoreList(frameQuad, fc[0], fc[1], dx, dy);
    io = scoreList(inset, ic[0], ic[1], -dx, -dy);
    fA = frameQuad[fo[0].i]; fB = frameQuad[fo[1].i];
    iA = inset[io[0].i]; iB = inset[io[1].i];
    /* Prefer the pairing that does not form an X; if neither/both, take shorter total length. */
    pairA = [[fA, iA], [fB, iB]];
    pairB = [[fA, iB], [fB, iA]];
    if (segmentsCross(pairA[0], pairA[1]) && !segmentsCross(pairB[0], pairB[1])) { return pairB; }
    if (segmentsCross(pairB[0], pairB[1]) && !segmentsCross(pairA[0], pairA[1])) { return pairA; }
    if (dist2(fA, iA) + dist2(fB, iB) <= dist2(fA, iB) + dist2(fB, iA)) { return pairA; }
    return pairB;
}
function sciBitmapInsetScale(group, placed, s) {
    var includeText = s.includeText !== false;
    if (!(s.fraction > 0 && s.fraction < 0.9) || !(s.lineWidth > 0 && s.lineWidth <= 20) ||
        (includeText && !(s.fontSize >= 4 && s.fontSize <= 72))) {
        throw new Error('Invalid scale bar settings');
    }
    var margin = s.margin >= 0 ? Number(s.margin) : 4;
    var textPad = includeText ? Number(s.fontSize) + 4 : Math.max(Number(s.lineWidth), 2);
    var start, end, color, line, label, b, left, top, right, bottom, frameW, frameH, barW, x0, lineY;
    var p, ux, uy, vx, vy, w, h, x, y, topEdge, botEdge, yBottom;
    /* Fresh linked PlacedItems often expose BL-first sciBitmapCorners (V toward
       visual top), so UV y=1 ("bottom") lands at the top. Prefer AI Y-up
       geometricBounds for Bottom-left / Bottom-right. */
    try {
        b = placed.geometricBounds;
        if (b && isFinite(b[0]) && isFinite(b[1]) && isFinite(b[2]) && isFinite(b[3])) {
            left = b[0]; top = b[1]; right = b[2]; bottom = b[3];
            frameW = right - left; frameH = top - bottom;
            if (frameW > 0.5 && frameH > 0.5) {
                barW = frameW * s.fraction;
                x0 = s.position === 'bottom-left' ? left + margin : right - margin - barW;
                lineY = bottom + margin + textPad;
                if (!(x0 >= left - 0.01 && x0 + barW <= right + 0.01 && lineY >= bottom - 0.01 && lineY <= top + 0.01)) {
                    throw new Error('Scale bar/margins do not fit inside this frame');
                }
                start = [x0, lineY];
                end = [x0 + barW, lineY];
                color = sciBitmapHexColor(s.color || '#ffffff');
                line = group.pathItems.add();
                line.setEntirePath([start, end]);
                line.filled = false; line.stroked = true; line.strokeWidth = s.lineWidth; line.strokeColor = color;
                try { line.strokeDashes = []; } catch (ignoreD) {}
                if (includeText) {
                    label = group.textFrames.add();
                    label.contents = String(s.label || '');
                    label.textRange.characterAttributes.size = s.fontSize;
                    sciBitmapApplyFigureType(label.textRange.characterAttributes, '', 'regular');
                    label.textRange.characterAttributes.fillColor = color;
                    label.position = [start[0] + (end[0] - start[0]) / 2 - label.width / 2, (start[1] + end[1]) / 2 - (s.fontSize + 2)];
                }
                return;
            }
        }
    } catch (boundsErr) {
        if (boundsErr.message && /Scale bar\/margins/.test(String(boundsErr.message))) { throw boundsErr; }
    }
    p = sciBitmapCorners(placed);
    ux = p[1][0] - p[0][0]; uy = p[1][1] - p[0][1]; vx = p[3][0] - p[0][0]; vy = p[3][1] - p[0][1];
    w = Math.sqrt(ux * ux + uy * uy); h = Math.sqrt(vx * vx + vy * vy);
    x = s.position === 'bottom-left' ? margin / w : 1 - margin / w - s.fraction;
    topEdge = (p[0][1] + p[1][1]) * 0.5; botEdge = (p[2][1] + p[3][1]) * 0.5;
    yBottom = topEdge >= botEdge ? 1 : 0;
    y = yBottom === 1 ? 1 - (margin + textPad) / h : (margin + textPad) / h;
    if (x < 0 || x + s.fraction > 1 || y < 0 || y > 1) { throw new Error('Scale bar/margins do not fit inside this frame'); }
    start = [p[0][0] + x * ux + y * vx, p[0][1] + x * uy + y * vy];
    end = [start[0] + s.fraction * ux, start[1] + s.fraction * uy];
    color = sciBitmapHexColor(s.color || '#ffffff');
    line = group.pathItems.add();
    line.setEntirePath([start, end]);
    line.filled = false; line.stroked = true; line.strokeWidth = s.lineWidth; line.strokeColor = color;
    try { line.strokeDashes = []; } catch (ignoreD2) {}
    if (includeText) {
        label = group.textFrames.add();
        label.contents = String(s.label || '');
        label.textRange.characterAttributes.size = s.fontSize;
        sciBitmapApplyFigureType(label.textRange.characterAttributes, '', 'regular');
        label.textRange.characterAttributes.fillColor = color;
        label.position = [start[0] + (end[0] - start[0]) / 2 - label.width / 2, (start[1] + end[1]) / 2 - (s.fontSize + 2)];
    }
}
