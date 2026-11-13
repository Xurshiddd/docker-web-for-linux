import os, sys, tarfile, tempfile, shutil
from pathlib import PurePosixPath
root=os.environ.get('RESTORE_ROOT','/data')
try:
    if os.listdir(root): raise ValueError('Tiklash faqat bo‘sh volume uchun mumkin')
    with tempfile.TemporaryFile(dir='/tmp') as tmp:
        total=0
        while True:
            chunk=sys.stdin.buffer.read(1024*1024)
            if not chunk: break
            total+=len(chunk)
            if total>100*1024*1024: raise ValueError('Arxiv 100 MB dan katta')
            tmp.write(chunk)
        tmp.seek(0)
        with tarfile.open(fileobj=tmp,mode='r:gz') as archive:
            members=archive.getmembers()
            if len(members)>10000: raise ValueError('Arxivda fayllar soni juda ko‘p')
            size=0
            for member in members:
                p=PurePosixPath(member.name)
                if p.is_absolute() or '..' in p.parts or not (member.isdir() or member.isfile()): raise ValueError('Arxivda xavfli yo‘l yoki havola mavjud')
                size+=member.size
                if size>1024**3: raise ValueError('Arxiv ichidagi fayllar 1 GB dan katta')
            for member in members:
                p=PurePosixPath(member.name)
                dest=os.path.join(root,*p.parts)
                if member.isdir(): os.makedirs(dest,exist_ok=True)
                elif member.isfile():
                    os.makedirs(os.path.dirname(dest),exist_ok=True)
                    source=archive.extractfile(member)
                    with open(dest,'xb') as target: shutil.copyfileobj(source,target)
    print('Volume tiklandi')
except Exception as exc:
    print(str(exc),file=sys.stderr)
    sys.exit(1)
