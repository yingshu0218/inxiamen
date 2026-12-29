"""Bake georeferenced land-use polygons, not aerial pixels, into a ground atlas.

Local metres (east, south), at one texel per metre. World Imagery acquisition
dates and survey limits are in docs/acceptance/{coast-01,lots-02,district-07}.md.
Tracks within work sites are visual only and never feed the street network.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
GEO = ROOT / 'public/geo'
# World X, Z, width, depth, atlas column, row. The shader uses the same index.
layout = json.loads((ROOT/'src/coast/lot-atlas.json').read_text())
atlas = Image.new('RGBA', (max(u+w for x,z,w,h,u,v in layout.values()),
                           max(v+h for x,z,w,h,u,v in layout.values())))
colors = dict(woods='#425941', grove='#596647', turf='#66784c', scrub='#817754',
              grass='#71774f', dry='#948261', earth='#a28669', fill='#ab9172',
              sand='#bea989', cut='#936e52', gravel='#a49c88', pit='#886c58',
              compound='#929182', concrete='#9e9c8e', apron='#918e80', dark='#76766b',
              pale='#b3ab94', kerb='#c4b99d', tar='#70716a', shade='#636459',
              tile='#8a7966', cover='#688a78', fence='#766d5c', track='#617e88',
              red='#a5614f', line='#d5c69e', blue='#768f98')


def scrub_edges(data, seed, soften_canopy):
    # Only unconsolidated soil, rough cover and tree belts get an irregular
    # margin. The same vectors always produce the same metre-scale mask.
    # Keep paving, the track, fences and the quay surveyed to their vertices.
    h,w = data.shape[:2]
    rng = np.random.default_rng(seed)

    def field(step):
        grid = rng.uniform(-1, 1, (h//step + 2, w//step + 2)).astype('float32')
        def interp(layer, n):
            i = np.arange(n)//step
            t = ((np.arange(n)%step)/step).astype('float32')
            return layer[:, i]*(1-t)+layer[:, i+1]*t
        return interp(interp(grid, w).T, h).T

    def offset():
        return np.rint(9*field(17)+5*field(6)+2.5*field(2)).astype(int)
    ids = [int(s[1:],16) for s in colors.values()]
    palette = np.array([[n>>16, n>>8 & 255, n & 255] for n in ids], dtype='uint8')
    code = np.zeros((h,w), dtype='uint8')
    def slot(label):
        return list(colors).index(label)+1
    rgb = data[:,:,0].astype('int32')*65536+data[:,:,1].astype('int32')*256+data[:,:,2]
    for i,n in enumerate(ids):
        code[rgb == n] = i+1
    def natural(a):
        return (a>0) & (a<=slot('sand')) & (a!=slot('turf'))
    u = np.clip(np.arange(w)+offset(),0,w-1)
    v = np.clip(np.arange(h)[:,None]+offset(),0,h-1)
    nearby = code[v,u]
    both = natural(code) & natural(nearby)
    code[both] = nearby[both]
    patch = .53*field(19)+.42*field(5)+.24*field(2)+.12*field(1)
    # Break up bare clearings and unmanaged ground, not manicured lawns.
    rough = (code==slot('scrub')) | (code==slot('grass'))
    soil = (code>=slot('dry')) & (code<=slot('sand'))
    trees = (code==slot('woods')) | (code==slot('grove'))
    code[rough & (patch>.18)] = slot('dry')
    code[rough & (patch<-.24)] = slot('grove')
    code[rough & (patch<-.49)] = slot('woods')
    code[soil & (patch>.42)] = slot('scrub')
    code[soil & (patch<-.4)] = slot('dry')
    code[trees & (patch>.29)] = slot('grass')
    code[trees & (patch<-.22)] = slot('woods')
    if soften_canopy:
        # Ease the outer 10–15 m of woods into the surrounding ground.
        # Measure coverage against transparency only. Roads, roof plinths
        # and the internal edge of a tree belt stay at full resolution.
        mask = Image.fromarray(data[:,:,3]).filter(ImageFilter.GaussianBlur(7))
        edge = trees & (np.asarray(mask)<255)
        t = np.clip((np.asarray(mask)[edge]/255 - .46)*1.9 + patch[edge]*.36, 0, 1)
        data[edge,3] = np.rint(255*t*t*(3-2*t))
    active = code>0
    data[active,:3] = palette[code[active]-1]


class Site:
    def __init__(self, x, z, w, h, row):
        self.x, self.z, self.row = x, z, row
        self.image = Image.new('RGBA', (w, h))
        self.draw = ImageDraw.Draw(self.image)

    def plot(self, color, vertices, width=0):
        pts = [(round(x-self.x), round(z-self.z)) for x,z in vertices]
        if width:
            self.draw.line(pts, fill=colors[color], width=width, joint='curve')
        else:
            self.draw.polygon(pts, fill=colors[color])

    def trace(self, text):
        for line in text.strip().splitlines():
            if not line.strip() or line.lstrip().startswith('#'):
                continue
            style, *pairs = line.split()
            color, _, width = style.partition('/')
            vertices = [tuple(map(int, p.split(','))) for p in pairs]
            self.plot(color, vertices, int(width or 0))

    def strip(self, x, z, dx, dz, u, v, w, d, col):
        n = math.hypot(dx,dz)
        self.plot(col, [(x+(dx*a-dz*b)/n, z+(dz*a+dx*b)/n)
                        for a,b in [(u,v),(u+w,v),(u+w,v+d),(u,v+d)]])

    def finish(self, fade=96, soften_canopy=False):
        # Feather the survey limit, without blurring any internal edges.
        data = np.array(self.image)
        scrub_edges(data, self.row + 468, soften_canopy)
        h,w = data.shape[:2]
        v,u = np.ogrid[:h,:w]
        rim = np.minimum(np.minimum(u,w-1-u), np.minimum(v,h-1-v))
        weight = np.clip((rim-4)/fade, 0, 1)
        data[:,:,3] = np.rint(data[:,:,3]*weight**2*(3-2*weight))
        return Image.fromarray(data)


def wutong():
    site = Site(5000,-4900,2048,1536,0)
    site.trace("""
    # West side of the interchange, housing courts and construction yards.
    grove 5000,-4900 6230,-4900 6145,-4679 5854,-4285 5600,-3955 5440,-3750 5420,-3364 5000,-3364
    compound 5192,-4900 5490,-4900 5706,-4699 5778,-4532 5560,-4172 5398,-4016 5265,-4103 5194,-4347
    grove 5149,-4704 5435,-4691 5587,-4582 5551,-4516 5404,-4602 5287,-4590 5238,-4485 5174,-4482
    concrete 5217,-4695 5420,-4685 5506,-4633 5420,-4475 5220,-4566
    turf 5228,-4637 5264,-4654 5305,-4649 5321,-4552 5283,-4528 5238,-4545
    apron 5254,-4488 5341,-4540 5618,-4360 5572,-4223 5331,-4321
    pale/9 5230,-4305 5360,-4395 5481,-4590 5544,-4700
    dark/18 5211,-4433 5275,-4483 5352,-4514 5410,-4502 5664,-4341
    shade/23 5198,-4701 5314,-4700 5408,-4690 5470,-4661 5682,-4514
    concrete/9 5277,-4436 5390,-4506 5433,-4509 5705,-4333
    dark/13 5259,-4653 5261,-4567 5288,-4518
    turf 5301,-4398 5365,-4425 5555,-4302 5507,-4229
    grove 5461,-4446 5522,-4557 5662,-4476 5604,-4360
    concrete 5504,-4458 5543,-4528 5649,-4463 5607,-4394
    grove 5204,-4407 5245,-4334 5302,-4277 5304,-4234 5230,-4185 5190,-4299
    fill 5241,-4284 5346,-4366 5556,-4228 5482,-4082 5391,-4030 5310,-4096
    earth 5254,-4273 5321,-4336 5354,-4312 5324,-4275 5292,-4249
    gravel 5260,-4248 5321,-4302 5407,-4237 5370,-4178 5312,-4145
    cut/6 5270,-4241 5340,-4171 5322,-4147
    pit 5338,-4149 5371,-4177 5465,-4116 5423,-4089
    sand/9 5278,-4311 5314,-4274 5376,-4225 5477,-4158
    pale/7 5483,-4145 5420,-4101 5388,-4104 5327,-4157 5294,-4217 5269,-4266
    gravel 5395,-4083 5456,-4138 5497,-4124 5453,-4059
    grove 5309,-4114 5370,-4078 5424,-4051 5464,-4080 5454,-4048 5402,-4001 5364,-4012
    turf 5160,-4150 5248,-4107 5330,-4016 5292,-3895 5230,-3880
    compound 5203,-3758 5305,-3745 5432,-3615 5368,-3450 5140,-3435 5126,-3658
    grove 5013,-4153 5042,-4321 5148,-4435 5165,-4215 5192,-4082 5110,-3998
    grove 5626,-4900 6041,-4900 5814,-4560 5656,-4497 5446,-4682
    concrete 5612,-4899 5827,-4890 5824,-4702 5758,-4582 5651,-4610 5554,-4687
    turf 5591,-4838 5762,-4838 5764,-4735 5590,-4735
    concrete/9 5573,-4654 5718,-4586 5809,-4473
    # Two distinct sites separated by the diagonal service lane.
    grove 6070,-4900 6456,-4900 6490,-4073 6468,-3861 6151,-3523 5810,-3655 5526,-3839 5765,-4295
    scrub 5983,-4572 6046,-4681 6179,-4786 6232,-4534 6224,-4398
    gravel 6071,-4690 6197,-4780 6209,-4671 6159,-4645 6066,-4638
    earth 6072,-4651 6193,-4659 6220,-4482 6112,-4514
    sand 6128,-4645 6194,-4653 6208,-4530 6145,-4511
    gravel 6106,-4643 6134,-4647 6158,-4529 6136,-4520 6116,-4568
    dry 6010,-4612 6039,-4642 6050,-4604 6079,-4600 6076,-4548 6032,-4574
    concrete 5964,-4537 5972,-4587 5999,-4581 5991,-4524
    cut/5 6152,-4670 6155,-4584 6153,-4519 6198,-4450
    pale/6 6116,-4580 6203,-4578 6204,-4559 6126,-4559
    fence/4 6128,-4506 6201,-4529
    earth/15 6190,-4525 6228,-4447 6250,-4384 6262,-4322
    # Wutong central clearing. The square enclosure and branch tracks are unroofed.
    scrub 5948,-4534 6206,-4413 6229,-4367 6192,-4251 6131,-4235 6062,-4205 5847,-4308
    grass 6143,-4402 6201,-4414 6224,-4372 6185,-4284 6139,-4265 6097,-4305
    grass 5912,-4401 5954,-4424 5985,-4365 5928,-4288 5860,-4319
    dry 5919,-4469 5948,-4509 6010,-4484 6043,-4424 6025,-4387 5964,-4408
    earth 5961,-4378 6030,-4399 6108,-4348 6120,-4314 6074,-4236 6045,-4247 6008,-4284 5976,-4298 5946,-4314
    fill 5992,-4362 6047,-4344 6076,-4312 6063,-4250 6014,-4269 5974,-4312
    sand/16 5889,-4405 5923,-4397 5982,-4386 6003,-4364 6034,-4347 6078,-4329
    dry/8 5992,-4341 6039,-4383 6135,-4433
    fence 6000,-4352 6068,-4319 6047,-4271 5981,-4295
    sand 6002,-4347 6064,-4317 6044,-4276 5985,-4296
    fill 6015,-4337 6043,-4322 6038,-4310 6024,-4318 6017,-4306 6006,-4311
    dry 6084,-4295 6112,-4314 6113,-4282 6082,-4253 6072,-4266
    earth/6 5975,-4399 5993,-4419 6002,-4457
    grove 6220,-4404 6253,-4374 6280,-4315 6184,-4257 6171,-4278 6210,-4308
    fill/11 5932,-4510 5975,-4492 6049,-4465 6141,-4422 6194,-4397 6218,-4378
    gravel/7 5934,-4527 6016,-4492 6103,-4456 6195,-4409 6210,-4389
    dark/3 5939,-4535 6058,-4479 6163,-4432 6200,-4413
    pale/5 5898,-4359 5878,-4317 5917,-4297 5945,-4348
    # South of the long divider. Sloped excavation and two service entrances.
    grass 5843,-4309 6065,-4204 6144,-4236 6263,-4274 6368,-4100 6242,-3898 6064,-4042 5895,-4076 5770,-4162
    scrub 5862,-4289 5927,-4265 5916,-4199 5877,-4146 5819,-4193
    dry/4 5810,-4230 5855,-4217 5895,-4183 5874,-4136 5904,-4095
    dry/5 5969,-4244 5945,-4202 5953,-4153 6006,-4139 6074,-4091
    gravel 6038,-4164 6149,-4245 6198,-4257 6206,-4209 6141,-4118 6090,-4079 6053,-4103
    dry 6059,-4135 6169,-4229 6152,-4154 6090,-4094
    scrub 6071,-4176 6143,-4233 6164,-4211 6128,-4158
    pale/6 5853,-4312 5997,-4248 6080,-4206 6124,-4184
    fence/3 6023,-4160 6145,-4239 6181,-4257 6184,-4208 6139,-4143 6084,-4078
    earth/8 5871,-4090 5941,-4149 6002,-4141 6086,-4093 6155,-4151 6186,-4226 6201,-4257
    fill 6199,-4248 6289,-4310 6324,-4252 6253,-4218
    grove 6191,-4224 6304,-4258 6314,-4230 6222,-4201
    sand 6192,-4192 6270,-4227 6324,-4226 6364,-4161 6326,-4131 6276,-4110 6224,-4155
    earth 6284,-4155 6357,-4167 6420,-4075 6354,-4004 6280,-4031
    fill/11 6308,-4232 6286,-4181 6306,-4141 6347,-4056 6374,-3991
    gravel/12 6071,-4043 6170,-4092 6252,-4145 6342,-4197
    fence/3 6093,-4047 6172,-4095 6248,-4146 6310,-4180
    scrub 6102,-4034 6246,-4129 6305,-4037 6193,-3928 6141,-3994
    # The former storage compound contains distinct pads, an earth bank
    # and an unpaved island. Only the narrow connectors are continuous.
    scrub 5834,-4078 5929,-4104 6044,-4069 6102,-4044 6194,-3974 6191,-3880 6106,-3843 5961,-3887 5899,-3956
    fill 5893,-4063 5940,-4090 6064,-4058 6085,-4040 6052,-3985 6017,-3954 5957,-4012
    gravel 5899,-4063 5939,-4089 5982,-4074 5967,-4038
    concrete 5986,-4073 6042,-4056 6022,-4020 5975,-4039
    dry 5929,-4030 5961,-4021 6028,-3960 5998,-3959 5962,-3998
    dark/3 5899,-4062 5946,-4087 6083,-4045 6101,-4021 6058,-3953
    dark/3 5908,-4060 5973,-4032 6007,-4009 6034,-3976
    dark/2 5949,-4084 5942,-4050
    gravel 6109,-4005 6148,-3983 6187,-3913 6143,-3863 6114,-3885 6131,-3952
    earth 6054,-3970 6099,-4009 6132,-3988 6110,-3933 6063,-3945
    concrete 6075,-3983 6099,-4009 6128,-3989 6113,-3967
    cover 6139,-3900 6178,-3937 6184,-3925 6156,-3884
    pale/12 5741,-4204 5808,-4122 5899,-4050 5948,-4011 5987,-3953 5996,-3938 5983,-3915
    earth 5850,-4125 5878,-4096 5894,-4061 5881,-4036 5842,-4057
    sand/6 5880,-4080 5914,-4104 5954,-4098 6066,-4072 6090,-4069
    pale/9 5996,-3938 6020,-3962 6065,-3950 6108,-3943 6138,-3900
    compound 5902,-4019 5946,-3960 5964,-3923 5941,-3879 5908,-3894
    apron 5926,-3940 5948,-3954 5965,-3930 5945,-3914
    pale/8 5925,-4037 5947,-3960 5988,-3899 5967,-3868 5854,-3803
    grove 5765,-3793 5996,-3950 6066,-3902 6069,-3786 6145,-3699 6005,-3571
    scrub 5692,-3805 5802,-3878 5863,-3831 5950,-3737 5913,-3670 5827,-3636
    turf 5590,-3842 5706,-3919 5808,-3834 5824,-3782 5750,-3666 5582,-3741
    compound 5655,-4042 5754,-4154 5879,-4046 5898,-3962 5841,-3870 5691,-3910 5625,-3966
    grove/15 5642,-3982 5697,-3922 5821,-3892 5885,-3927
    grove 5460,-3835 5593,-3904 5625,-3688 5840,-3573 5685,-3439 5463,-3519
    gravel/9 5563,-3894 5669,-3820 5758,-3744 5942,-3532
    compound 5827,-3540 5971,-3656 6117,-3586 6124,-3453 5938,-3376
    dark/17 5717,-3546 5928,-3667 6036,-3749 6142,-3619
    earth 6065,-3719 6174,-3835 6332,-3895 6417,-3768 6388,-3610 6226,-3569
    grass 6128,-3659 6232,-3753 6375,-3705 6303,-3553 6254,-3507
    gravel/13 5960,-3800 6053,-3680 6102,-3632 6163,-3603 6212,-3510
    compound 6251,-3804 6465,-3916 6553,-3785 6490,-3621 6305,-3612
    """)

    # The diagonal worksite follows the access lane.
    for u,v,w,d,col in [
        (0,0,274,153,'earth'),(4,4,258,132,'pit'),(144,6,109,43,'cover'),
        (156,58,87,55,'dry'),(37,47,70,53,'cut'),(73,59,32,26,'cover'),
        (5,6,240,15,'gravel'),(13,12,94,9,'concrete'),(-7,-9,280,7,'pale'),
        (0,129,276,8,'concrete'),(123,-77,11,192,'sand'),(15,118,126,4,'fence'),
        (20,26,80,7,'fill'),(20,18,7,107,'fill'),(87,28,4,78,'dry'),
        (-140,52,125,75,'concrete'),(-134,64,103,12,'pale'),(-125,97,88,16,'blue')]:
        site.strip(6232,-3888,155,-106,u,v,w,d,col)
    for k in range(4):
        site.strip(6105,-4645,1,0,0,k*24,32,5,'concrete')
        site.strip(6165,-4645,1,0,0,k*24,28,5,'concrete')
        site.strip(6105,-4645,1,0,0,k*24+6,6,10,'gravel')
        site.strip(6165,-4645,1,0,15,k*24+6,12,10,'gravel')
    for x,z in [(6116,-4639),(6132,-4615),(6115,-4585),(6187,-4622),(6172,-4571)]:
        site.strip(x,z,1,0,0,0,5,6,'dark')
    site.trace("""
    # Work yards around the visible roofs. Retain access to the excavation.
    grove 5221,-4323 5315,-4359 5354,-4276 5308,-4240 5271,-4213 5262,-4169 5225,-4266
    gravel 5261,-4232 5286,-4258 5348,-4271 5394,-4237 5402,-4197 5321,-4134 5287,-4159
    fill 5399,-4201 5444,-4132 5509,-4090 5455,-4051 5373,-4127
    cut 5396,-4189 5421,-4181 5488,-4116 5456,-4082 5360,-4153
    sand/7 5294,-4360 5329,-4316 5397,-4230 5421,-4213 5498,-4110
    pale/4 5300,-4343 5375,-4244 5379,-4233
    grove 5375,-4296 5412,-4368 5486,-4310 5434,-4223
    dark/8 5466,-4372 5478,-4329 5452,-4281 5431,-4232 5409,-4213 5372,-4181 5321,-4130
    apron 5482,-4312 5604,-4254 5515,-4105 5421,-4202
    turf 5488,-4255 5543,-4222 5513,-4174 5455,-4208
    dark/5 5472,-4318 5541,-4289 5563,-4247 5521,-4151 5508,-4128 5472,-4143
    concrete/4 5320,-4240 5370,-4225 5403,-4235 5453,-4318
    concrete/4 5478,-4188 5535,-4294
    earth/6 5966,-4241 5980,-4212 5988,-4189 5971,-4151
    dark/2 5980,-4245 6084,-4191 6134,-4171 6169,-4209 6168,-4245
    dark/2 6153,-4248 6088,-4206 6041,-4181
    concrete/3 6165,-4225 6163,-4178 6126,-4125 6067,-4086
    dry 6022,-4237 6056,-4226 6091,-4289 6073,-4283
    sand/5 5904,-4388 5963,-4371 6017,-4351 6058,-4333
    sand/6 5985,-4238 6030,-4224 6057,-4272
    gravel 6000,-4336 6013,-4347 6026,-4340 6017,-4330
    pale 6049,-4326 6066,-4316 6061,-4309 6044,-4318
    grove/10 6184,-4271 6209,-4306 6209,-4346 6213,-4397
    grove/10 6197,-4227 6296,-4248
    """)
    for k in range(5):
        site.strip(5372,-4154,74,69,k*22,-32,2,47,'gravel')
        site.strip(5372,-4154,74,69,k*22,10,21,2,'pale')
        site.strip(6116,-4173,34,-4,-43,k*6,43,1,'dry')
    for b in json.loads((ROOT/'src/ordinary-surveys/xm-020-wutong.json').read_text())['buildings']:
        path = b['rings'][0]
        site.plot('pale',path+[path[0]],7)
        site.plot('apron',path)
    seafront(site)
    return site.finish()

def seafront(site):
    site.trace("""
    # Roadside tree belts, the clearings to the east and coastal dunes.
    woods 6248,-4900 6432,-4900 6480,-4689 6665,-4594 6806,-4370 6781,-3836 6705,-3480 6651,-3364 6598,-3364 6575,-3612 6492,-3892 6315,-4219 6242,-4460
    scrub 6389,-4900 6867,-4900 6934,-4538 6948,-4404 6945,-4035 6904,-3834 6820,-3854 6725,-4066 6619,-4336 6519,-4464
    dry 6352,-4829 6424,-4860 6485,-4767 6518,-4683 6526,-4485 6361,-4487 6354,-4583
    gravel 6362,-4900 6406,-4900 6509,-4780 6469,-4754 6481,-4690 6399,-4620 6361,-4635
    grass 6457,-4831 6556,-4749 6546,-4634 6577,-4566 6529,-4512 6502,-4628 6463,-4698
    earth 6361,-4584 6428,-4588 6467,-4610 6512,-4577 6521,-4487 6357,-4494
    fill/5 6368,-4590 6384,-4666 6419,-4686 6432,-4644 6435,-4568 6494,-4510 6521,-4510
    grove 6352,-4493 6527,-4481 6753,-4458 6793,-4376 6617,-4313 6433,-4326 6366,-4386
    pale/4 6438,-4821 6500,-4796 6539,-4702 6616,-4665 6691,-4586 6757,-4530
    grove 6696,-4855 6771,-4771 6842,-4736 6902,-4637 6850,-4557 6690,-4689
    dry/5 6648,-4898 6654,-4819 6733,-4789 6815,-4656 6854,-4610
    compound 6539,-4560 6727,-4550 6765,-4498 6728,-4447 6624,-4454 6536,-4466
    pale 6544,-4543 6592,-4541 6590,-4466 6544,-4468
    concrete/8 6647,-4553 6652,-4493 6672,-4491 6672,-4437
    tar/11 6347,-4443 6567,-4432 6731,-4435 6900,-4395
    turf 6403,-4361 6518,-4395 6541,-4345 6670,-4338 6652,-4209 6533,-4158 6468,-4242
    earth 6414,-4358 6510,-4390 6537,-4310 6465,-4297 6419,-4328
    sand 6425,-4321 6530,-4330 6577,-4312 6606,-4237 6582,-4204 6505,-4188
    turf 6471,-4279 6482,-4291 6497,-4288 6520,-4256 6500,-4243
    dry/7 6431,-4320 6529,-4338 6560,-4329 6605,-4252 6666,-4214 6730,-4180
    grove 6666,-4327 6836,-4378 6914,-4316 6812,-4279 6739,-4198 6677,-4231
    earth 6664,-4241 6715,-4205 6785,-4198 6765,-4157 6630,-4190
    grove 6475,-4156 6533,-4186 6651,-4169 6711,-4102 6873,-4067 6874,-3773 6728,-3364 6607,-3364 6588,-3700 6558,-3918
    grass 6794,-3976 6892,-4044 6901,-3897 6791,-3516 6717,-3530
    dry/5 6853,-4352 6887,-4299 6858,-4182 6895,-4081 6849,-3914 6824,-3846 6787,-3747 6749,-3522
    dry/4 6588,-4757 6646,-4732 6742,-4606 6753,-4573 6770,-4493
    woods/29 6309,-4865 6324,-4584 6332,-4475 6363,-4378 6436,-4252 6543,-4067 6611,-3946 6642,-3833 6647,-3668
    """)
    for k in range(6):
        site.strip(6419,-4356,95,-13,0,k*7,102,6,'cut' if k%2 else 'tile')
        site.strip(6524,-4236,71,-8,0,k*6,65,5,'dry' if k%2 else 'earth')
    for k in range(3):
        site.strip(6574,-4335,6,18,0,-k*23,63,20,'earth' if k!=1 else 'grass')
    site.strip(6517,-4289,1,0,0,0,49,33,'gravel')
    site.strip(6517,-4289,1,0,4,3,40,27,'turf')
    # Rounded blue oval and its grass infield by the coastal road.
    def oval(cx,cz,a,b,angle,r,color):
        c,d = math.cos(angle), math.sin(angle)
        pts = []
        for k in range(4):
            for t in np.linspace(k*math.pi/2,(k+1)*math.pi/2,7):
                x = (a-r)*(1 if k in (0,3) else -1) + r*math.cos(t)
                z = (b-r)*(1 if k<2 else -1) + r*math.sin(t)
                pts.append((cx+c*x-d*z,cz+d*x+c*z))
        site.plot(color,pts)
    for k,color in [(0,'pale'),(2,'track'),(9,'turf')]:
        oval(6484,-4265,36-k,21-k,.976,16-k,color)


def haitian():
    site = Site(-5540,-3080,1536,1280,1536)
    bank = json.loads((ROOT/'src/coast/haitian.json').read_text())['bank']
    site.trace("""
    apron -5298,-2381 -4920,-3080 -4104,-3080 -4142,-2914 -4483,-2899 -4756,-2525 -5112,-2282
    concrete -5092,-2313 -4798,-3080 -4518,-3080 -4696,-2660
    gravel -4908,-2470 -4809,-2689 -4752,-2777 -4633,-2734 -4749,-2610
    dark -4720,-2803 -4605,-3009 -4494,-2953 -4588,-2763
    apron -4693,-2779 -4623,-2917 -4553,-2870 -4607,-2742
    grove -4601,-2770 -4458,-2971 -4300,-2997 -4258,-2908 -4459,-2775
    concrete -4526,-2853 -4438,-2958 -4376,-2905 -4428,-2846
    dark/11 -4846,-2561 -4691,-2869 -4576,-3079
    dark/9 -4693,-2852 -4538,-2798 -4441,-2943 -4225,-2967
    concrete/6 -4734,-2797 -4590,-2737
    grove -5470,-1941 -5100,-2166 -4806,-2342 -4166,-2923 -4004,-3007 -4004,-1800 -5539,-1800
    compound -5502,-1929 -5262,-2081 -5117,-2145 -4970,-2202 -4837,-2302 -4137,-2916 -4082,-2882 -4266,-2710 -4544,-2388 -4930,-2015 -5151,-1970 -5444,-1846
    woods -4484,-2491 -4360,-2702 -4169,-2809 -4100,-2639 -4291,-2478 -4339,-2307
    grove -4914,-2211 -4707,-2373 -4622,-2323 -4742,-2160 -4822,-2158
    concrete -4893,-2190 -4801,-2167 -4755,-2121 -4793,-2030 -4859,-2069
    concrete -4696,-2346 -4576,-2447 -4516,-2380 -4560,-2255 -4626,-2276
    compound -4595,-2336 -4407,-2283 -4411,-2046 -4497,-1964 -4661,-2122
    apron -4462,-2293 -4323,-2363 -4025,-2265 -4023,-1812 -4236,-1800 -4439,-1940
    earth -4207,-2362 -4127,-2413 -4028,-2352 -4031,-2151 -4156,-2099 -4223,-2120
    grove -5524,-1882 -5247,-1953 -5130,-2031 -5001,-2037 -4941,-2015 -5127,-1912 -5461,-1800
    tar/18 -5378,-1939 -5161,-2045 -4948,-2153 -4796,-2274 -4552,-2489 -4299,-2710 -4134,-2856
    pale/5 -5378,-1949 -5161,-2056 -4948,-2164 -4797,-2286 -4558,-2499 -4307,-2718 -4142,-2865
    dark/9 -4728,-2328 -4652,-2251 -4551,-2176
    grove/14 -4684,-2334 -4557,-2435 -4480,-2387
    tar/9 -4853,-2166 -4783,-2104 -4683,-2019 -4642,-1976
    grove/26 -4580,-1813 -4486,-2241 -4471,-2406 -4405,-2569 -4260,-2746
    """)
    # Quay coping, paved corridor behind the pontoons and container lanes.
    site.plot('concrete', bank[20:], 28)
    site.plot('apron', bank[:9], 32)
    site.plot('pale', bank, 5)
    def lane(u,v,w,d,col):
        site.strip(-5252,-2387,502,-1010,u,v,w,d,col)
    for lo,hi in [(170,258),(277,427),(449,606),(629,755),(785,910)]:
        for v in [170,219,262]:
            lane(lo,v,hi-lo,34 if v==170 else 31 if v==219 else 12,'apron')
            lane(lo,v,hi-lo,1,'kerb')
            for j in range(lo,hi,14):
                lane(j,v,1,11 if v==262 else 28,'pale')
    for u in [159,268,438,619,769]:
        lane(u-6,140,12,155 if u>160 else 84,'dark')
    for u,v,end in [(30,159,921),(267,285,439),(453,296,918)]:
        lane(u,v-5,end-u,10,'dark')
        for j in range(u,end-8,22):
            lane(j,v,8,1,'pale')
    # The playing field behind the quay is distinct from the paved schoolyard.
    for r,col in [(1,'concrete'),(.91,'red'),(.73,'turf')]:
        pts=[]
        for t in np.linspace(0,math.tau,81):
            a=math.copysign(abs(math.cos(t))**.72,math.cos(t))*68*r
            b=math.copysign(abs(math.sin(t))**.75,math.sin(t))*34*r
            pts.append((-4770+.76*a+.65*b,-2258-.65*a+.76*b))
        site.plot(col,pts)
    site.strip(-4770,-2258,76,-65,-.7,-23,1.4,46,'pale')
    for dz in [-21,20]:
        site.strip(-4770,-2258,76,-65,-35,dz,70,1,'pale')
    for dx in [-35,34]:
        site.strip(-4770,-2258,76,-65,dx,-21,1,42,'pale')
    for j in range(3):
        site.strip(-4712,-2306,76,-65,-9,j*18-25,26,17,'red')
        site.strip(-4712,-2306,76,-65,-7,j*18-23,22,13,'turf')
    site.plot('grove',[(-4736,-2177),(-4668,-2246),(-4630,-2191),(-4688,-2131)])
    site.plot('dark',[(-4630,-2419),(-4574,-2470),(-4501,-2415),(-4500,-2267)],7)
    return site.finish()

# Traces use a local 640 m survey frame. The final texels are cropped
# inside the frame to leave a margin for plotting wide roads and trees.
class Parcel(Site):
    def __init__(self, name, seed):
        if name == 'wutong-north':
            self.left, self.top, w, h = 5635, -5375, 640, 640
        else:
            self.left, self.top, w, h = layout[name][:4]
        super().__init__(320-w//2, 320-h//2, w, h, seed)
        self.name = name
        self.belts = []

    def detail(self, line):
        # Repeated orthogonal pavement markings, relative to a measured bearing.
        if line.startswith(('grove/', 'woods/')):
            marker, *coords = line.split()
            width = int(marker.split('/')[1])
            self.belts.append([width, *[[self.left-self.x+x,self.top-self.z+z]
                for x,z in (map(int,v.split(',')) for v in coords)]])
        if not line.startswith('row '):
            self.trace(line)
            return
        _, color, *values = line.split()
        x,z,angle,width,depth,n,step,rows,pitch = map(float, values)
        a = math.radians(angle)
        for j in range(int(rows)):
            for i in range(int(n)):
                self.strip(x,z,math.cos(a),math.sin(a),i*step,j*pitch,width,depth,color)

    def courtyards(self):
        path = ROOT/f'src/ordinary-surveys/xm-021-{self.name}.json'
        if not path.exists():
            return
        # The paving and shadow plinth follow the same building rings at
        # all distances. Leave thin pedestrian passages around the houses.
        for b in json.loads(path.read_text())['buildings']:
            ring = [(x-self.left+self.x,z-self.top+self.z) for x,z in b['rings'][0]]
            self.plot('concrete', ring + ring[:1], 2 if 'lanes' in self.name else 6)
            self.plot('dark', ring)


def south_terraces():
    # Village and tree belts beside the uphill road to the reservoir.
    # Follow the two carriageways separately across the wide bend.
    site = Site(*layout['south-terraces'][:4], 7207)
    site.trace("""
    woods -959,3970 -447,3970 -447,4828 -959,4828
    compound -959,4208 -909,4168 -794,4120 -683,4136 -642,4194 -549,4264 -486,4325 -461,4465 -556,4588 -633,4679 -631,4828 -959,4828
    grove -812,4077 -755,4068 -740,4138 -763,4144 -801,4132
    apron -959,4091 -916,4068 -880,4119 -820,4127 -837,4199 -938,4233
    grove -919,4257 -864,4243 -824,4257 -797,4227 -738,4250 -783,4304 -845,4283 -904,4289
    grove -958,4359 -927,4361 -919,4490 -921,4540 -959,4551
    concrete -827,4364 -784,4320 -751,4333 -756,4405 -718,4437 -771,4478 -794,4506 -832,4516
    gravel -794,4397 -733,4439 -758,4471 -803,4461
    concrete -934,4524 -858,4528 -847,4613 -945,4617
    grove -958,4619 -916,4617 -897,4668 -941,4680
    grove -772,4711 -714,4703 -663,4722 -711,4732 -746,4732
    grove -634,4373 -566,4367 -556,4423 -590,4440 -586,4412 -625,4418
    grass -543,4384 -495,4373 -462,4391 -506,4444 -530,4425
    grove -498,4472 -466,4465 -453,4577 -543,4622 -600,4603 -592,4574
    apron/17 -817,4684 -815,4635 -810,4510 -805,4430 -798,4384 -786,4355 -751,4290 -678,4212 -652,4179
    dark/20 -819,4732 -841,4665 -847,4595 -849,4544 -839,4502 -831,4435 -829,4397 -821,4367 -809,4345 -760,4293 -683,4219 -665,4199 -622,4114 -571,4061
    grove/9 -757,4283 -701,4231 -658,4184 -632,4124
    apron -854,4496 -817,4474 -800,4491 -797,4528 -839,4537
    """)
    # Colour the planting beds below the canopy samples, preserving access
    # to each row. Do not instantiate another set of trees here.
    stems = np.fromfile(GEO/'hill-canopies-d8347b039aa8.bin', '<i2').reshape(-1,3)
    for x,z,bits in stems.tolist():
        if site.x <= x < site.x+512 and site.z <= z < site.z+858:
            r = (bits & 255)/16
            site.draw.ellipse((x-site.x-r,z-site.z-r,x-site.x+r,z-site.z+r), fill=colors['grove'])
    homes = json.loads((ROOT/'src/ordinary-surveys/xm-030-slope.json').read_text())['buildings']
    for b in homes:
        ring = b['rings'][0]
        site.plot('concrete', ring + ring[:1], 5)
        site.plot('shade', ring + ring[:1], 2)
        site.plot('dark', ring)
    for kind, _, _, *xy in json.loads((ROOT/'src/south-hillside-lanes.json').read_text()):
        path = list(zip(xy[::2], xy[1::2]))
        site.plot('apron' if kind < 0 else 'kerb', path, 3 if kind < 0 else 5)
        site.plot('concrete' if kind < 0 else 'tar', path, 2 if kind < 0 else 4)
    return site.finish(fade=40, soften_canopy=True)


def parcels():
    out = {}
    for row in (ROOT/'tools/data/lots-02.txt').read_text().splitlines():
        line = row.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('['):
            name = line[1:-1]
            assert name not in out
            site = out[name] = Parcel(name, 7100+len(out))
        else:
            site.detail(line)
    assert set(out) == (set(layout) - {'haitian','wutong','south-terraces'}) | {'wutong-north'}
    for site in out.values():
        site.courtyards()
    return out


def bake(atlas_file=GEO/'coast-lots-v2.webp', belts_file=ROOT/'src/coast/lot-belts.json'):
    # Keep the original panel seeds and scales. Join the north extension
    # before mipmapping so the two fades never open a gap in Wutong.
    east = Image.new('RGBA', tuple(layout['wutong'][2:4]))
    east.paste(wutong(), (0,512))
    panels = {'wutong': east, 'haitian': haitian(), 'south-terraces': south_terraces()}
    fields = parcels()
    paths = [json.dumps(belt, separators=(',',':'))
             for site in fields.values() for belt in site.belts]
    belts_file.write_text('[\n  '+',\n  '.join(paths)+'\n]\n')
    for name, site in fields.items():
        patch = site.finish(fade=42, soften_canopy=name in ('south-lanes','wutong-north'))
        if name == 'wutong-north':
            x,z = layout['wutong'][:2]
            east.alpha_composite(patch, (site.left-x, site.top-z))
        else:
            panels[name] = patch

    used = Image.new('L', atlas.size)
    for name, image in panels.items():
        x,z,w,h,u,v = layout[name]
        assert image.size == (w,h) and not used.crop((u,v,u+w,v+h)).getbbox()
        used.paste(255,(u,v,u+w,v+h))
        # Cache both sides of any shared piece of ground identically.
        # The shader can then sample just one atlas rectangle at a time.
        for other, base in panels.items():
            if other == name:
                break
            ox,oz,ow,oh,_,_ = layout[other]
            l,t,r,b = max(x,ox), max(z,oz), min(x+w,ox+ow), min(z+h,oz+oh)
            if l < r and t < b:
                overlap = Image.alpha_composite(
                    base.crop((l-ox,t-oz,r-ox,b-oz)), image.crop((l-x,t-z,r-x,b-z)))
                image.paste(overlap,(l-x,t-z))
                base.paste(overlap,(l-ox,t-oz))
    for name, image in panels.items():
        atlas.paste(image, tuple(layout[name][4:]))
    atlas.save(atlas_file, lossless=True, method=6, exact=True)


if __name__ == '__main__':
    bake()
