$(function(){

	$(document).on('click','a[href*="wa.me"], a[href*="api.whatsapp.com"]',function(){
		if(typeof gtag==='function'){ gtag('event','conversion',{'send_to':'AW-18607454545/23NJCO3qtMkdENHy3KhF'}); }
	});

	new Parallax();	
	
	$('#form_subscription').submit(function(e){
		e.preventDefault();
		$(this).find('button').prop('disabled',true).html('Enviando...');
		var obj = get_form(this);
		ajax('site/forms/subscribe',obj)
			.then(function(data){
				$('#form_subscription button').prop('disabled',false).html('Enviar');
				Swal.fire({type:'success',html:data.message});
				$('#form_subscription [name]').val('');
			});
	});

	var scrollNav = function(){
		if(this.pageYOffset>100){
			$('header').addClass('scroll');
		}else{
			$('header').removeClass('scroll');
		}
	}

	$(window).scroll(function(){
		scrollNav();
	});
	scrollNav();

	$('header.header .mobile-icon').click(function(){
		$('header.header .menu').toggleClass('active');
	});
	$('header.header .menu .close').click(function(){
		$('header.header .menu').removeClass('active');
	});

	new WOW().init();
	$.scrollUp({scrollText:'<i class="fa fa-angle-up"></i>'});


});