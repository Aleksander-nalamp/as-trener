"""Test w prawdziwej przeglądarce (opcjonalny): pip install playwright && playwright install chromium
Uruchom: python3 build.py && python3 tests/browser_smoke.py"""
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':1500,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        pg.on('console', lambda m: errs.append('CONSOLE '+m.type+' '+m.text) if m.type in ('error','warning') else None)
        import pathlib
        await pg.goto((pathlib.Path(__file__).parent.parent/'dist'/'index.html').resolve().as_uri())
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='shot1.png')
        # zero, motor, upload, repeat, run
        for sel in ['#c-zero','#c-motor']:
            await pg.click('[data-t=control]'); await pg.click(sel)
        await pg.click('[data-t=programs]')
        await pg.click('#g-upall')
        await pg.click('#pd-rep')
        await pg.evaluate("sim.warp=10")
        await pg.click('#g-start')
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path='shot2.png')
        await pg.wait_for_timeout(9000)
        await pg.screenshot(path='shot3.png')
        out = await pg.evaluate("document.getElementById('tout').innerText")
        print(out[-1500:])
        print('\n'.join(errs[:20]))
        await b.close()
asyncio.run(main())
